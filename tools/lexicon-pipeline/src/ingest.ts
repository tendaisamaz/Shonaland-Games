// Phase 3 ingest stage: read curator review CSV rows, apply reviewer decisions,
// clean each word, keep unglossed review candidates as needs_gloss and dedupe by token_key.

import { cleanPiece } from './clean.ts';
import { parseCsv } from './csv.ts';
import { compareStrings, type SourceWord } from './types.ts';

export interface IngestFile {
  name: string;
  text: string;
}

export interface IngestStats {
  files: number;
  rowsRead: number;
  words: number;
  reviewed: number;
  unreviewed: number;
  needsGloss: number;
  missingGloss: number;
  missingPos: number;
  duplicates: number;
  skippedByDecision: Record<string, number>;
  cleanRejected: number;
  cleanRejectReasons: Record<string, number>;
  invalidNumbers: number;
}

export interface IngestResult {
  words: SourceWord[];
  stats: IngestStats;
  errors: string[];
}

type CsvRow = Record<string, string>;

function rowValue(row: CsvRow, name: string): string {
  return (row[name] ?? '').trim();
}

function mergeSources(existing: SourceWord, incoming: SourceWord): SourceWord {
  const sources = [...new Set([...existing.sources, ...incoming.sources])].sort(compareStrings);
  const statusRank: Record<string, number> = { reviewed: 2, unreviewed: 1, needs_gloss: 0 };
  const rank = (word: SourceWord): number => statusRank[word.reviewStatus] ?? 0;
  const preferIncoming =
    incoming.frequencyCount > existing.frequencyCount ||
    (incoming.frequencyCount === existing.frequencyCount && rank(incoming) > rank(existing)) ||
    (incoming.frequencyCount === existing.frequencyCount &&
      rank(incoming) === rank(existing) &&
      incoming.gloss.trim() !== '' &&
      existing.gloss.trim() === '') ||
    (incoming.frequencyCount === existing.frequencyCount &&
      rank(incoming) === rank(existing) &&
      (incoming.gloss.trim() !== '') === (existing.gloss.trim() !== '') &&
      compareStrings(incoming.word, existing.word) < 0);
  const chosen = preferIncoming ? incoming : existing;
  return { ...chosen, sources, sourceCount: sources.length };
}

interface PendingMerge {
  label: string;
  word: string;
  targetKey: string;
  gloss: string;
  pos: string;
}

export function ingestReviewFiles(files: readonly IngestFile[]): IngestResult {
  const byKey = new Map<string, SourceWord>();
  const pendingMerges: PendingMerge[] = [];
  const errors: string[] = [];
  const skippedByDecision: Record<string, number> = {};
  const cleanRejectReasons: Record<string, number> = {};
  const stats: IngestStats = {
    files: files.length,
    rowsRead: 0,
    words: 0,
    reviewed: 0,
    unreviewed: 0,
    needsGloss: 0,
    missingGloss: 0,
    missingPos: 0,
    duplicates: 0,
    skippedByDecision,
    cleanRejected: 0,
    cleanRejectReasons,
    invalidNumbers: 0,
  };

  const bump = (map: Record<string, number>, key: string): void => {
    map[key] = (map[key] ?? 0) + 1;
  };

  for (const file of files) {
    let rows: string[][];
    try {
      rows = parseCsv(file.text);
    } catch (err) {
      errors.push(`${file.name}: ${(err as Error).message}`);
      continue;
    }
    if (rows.length === 0) {
      errors.push(`${file.name}: CSV is empty`);
      continue;
    }
    const header = rows[0].map((h) => h.trim());
    const col = new Map(header.map((h, i) => [h, i]));
    if (!col.has('word')) {
      errors.push(`${file.name}: missing required column "word"`);
      continue;
    }

    for (let line = 1; line < rows.length; line++) {
      const raw = rows[line];
      if (raw.length === 0) continue;
      const row: CsvRow = {};
      for (const [name, index] of col) row[name] = raw[index] ?? '';
      stats.rowsRead += 1;
      const label = `${file.name}:${line + 1}`;

      const rawWord = rowValue(row, 'word');
      if (!rawWord) {
        errors.push(`${label}: missing word`);
        continue;
      }

      const decision = rowValue(row, 'review_decision').toLowerCase();
      if (decision && !['accept', 'reject', 'fix', 'merge'].includes(decision)) {
        errors.push(`${label}: unknown review_decision "${decision}" for word "${rawWord}"`);
        continue;
      }
      if (decision === 'reject') {
        bump(skippedByDecision, decision);
        continue;
      }
      const pos = rowValue(row, 'review_pos') || rowValue(row, 'kaikki_pos');
      const gloss = rowValue(row, 'review_gloss') || rowValue(row, 'kaikki_gloss');
      if (decision === 'merge') {
        bump(skippedByDecision, decision);
        const match = /^merge\s+into\s+(.+)$/i.exec(rowValue(row, 'review_note'));
        if (!match) {
          errors.push(`${label}: merge row needs review_note "merge into <word>" for word "${rawWord}"`);
          continue;
        }
        const targetRaw = match[1].trim();
        const targetClean = cleanPiece(targetRaw, { rejectUppercase: true, rejectStopwords: false });
        if (!targetClean.ok) {
          errors.push(`${label}: merge target "${targetRaw}" for word "${rawWord}" is not a playable word`);
          continue;
        }
        pendingMerges.push({ label, word: rawWord, targetKey: targetClean.word.key, gloss, pos });
        continue;
      }

      const cleaned = cleanPiece(rawWord, { rejectUppercase: true, rejectStopwords: false });
      if (!cleaned.ok) {
        stats.cleanRejected += 1;
        bump(cleanRejectReasons, cleaned.reason);
        continue;
      }

      const curated = decision === 'accept' || decision === 'fix';
      if (curated && !gloss) {
        errors.push(`${label}: decision "${decision}" needs an English gloss for word "${rawWord}"`);
        continue;
      }

      const corpusRaw = rowValue(row, 'corpus_count');
      const corpusCount = corpusRaw === '' ? 0 : Number(corpusRaw);
      if (!Number.isFinite(corpusCount) || corpusCount < 0) {
        stats.invalidNumbers += 1;
        errors.push(`${label}: bad corpus_count "${corpusRaw}" for word "${rawWord}"`);
        continue;
      }

      const sources = [...new Set(rowValue(row, 'sources').split(';').map((s) => s.trim()).filter(Boolean))].sort(compareStrings);
      const sourceCountRaw = rowValue(row, 'source_count');
      const sourceCountNum = sourceCountRaw === '' ? sources.length : Number(sourceCountRaw);
      if (!Number.isInteger(sourceCountNum) || sourceCountNum < 0) {
        stats.invalidNumbers += 1;
        errors.push(`${label}: bad source_count "${sourceCountRaw}" for word "${rawWord}"`);
        continue;
      }

      const word: SourceWord = {
        word: cleaned.word.display,
        tokenKey: cleaned.word.key,
        pos,
        gloss,
        frequencyCount: corpusCount,
        sourceCount: sources.length > 0 ? sources.length : sourceCountNum,
        sources,
        reviewStatus: curated ? 'reviewed' : gloss ? 'unreviewed' : 'needs_gloss',
        isCurated: curated,
        isIdeophone: false,
        nounClass: rowValue(row, 'noun_class'),
        exampleSentence: rowValue(row, 'example_sentence'),
      };

      const existing = byKey.get(word.tokenKey);
      if (existing) {
        stats.duplicates += 1;
        byKey.set(word.tokenKey, mergeSources(existing, word));
      } else {
        byKey.set(word.tokenKey, word);
      }
    }
  }

  // Merge rows can come before or after their target row. Apply them now.
  for (const merge of pendingMerges) {
    const target = byKey.get(merge.targetKey);
    if (!target) {
      errors.push(`${merge.label}: merge target for word "${merge.word}" was not found`);
      continue;
    }
    if (target.gloss.trim() === '' && merge.gloss.trim() !== '') target.gloss = merge.gloss;
    if (target.pos.trim() === '' && merge.pos.trim() !== '') target.pos = merge.pos;
    if (target.reviewStatus === 'needs_gloss' && target.gloss.trim() !== '') {
      target.reviewStatus = 'unreviewed';
    }
  }

  const words = [...byKey.values()].sort((a, b) => compareStrings(a.word, b.word));
  stats.words = words.length;
  stats.reviewed = words.filter((w) => w.reviewStatus === 'reviewed').length;
  stats.unreviewed = words.filter((w) => w.reviewStatus === 'unreviewed').length;
  stats.needsGloss = words.filter((w) => w.reviewStatus === 'needs_gloss').length;
  stats.missingGloss = words.filter((w) => w.gloss.trim() === '').length;
  stats.missingPos = words.filter((w) => w.pos.trim() === '').length;
  return { words, stats, errors };
}

export function ingestReviewCsv(name: string, text: string): IngestResult {
  return ingestReviewFiles([{ name, text }]);
}
