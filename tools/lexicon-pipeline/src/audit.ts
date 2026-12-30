#!/usr/bin/env node
// Stage 0 audit (spec §12.2): count usable words from every open source in data/raw.
// Run: node tools/lexicon-pipeline/src/audit.ts
//      node tools/lexicon-pipeline/src/audit.ts --raw <dir> --out <dir>

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { execFileSync } from 'node:child_process';
import { CANDIDATE_ALPHABET } from '../../../packages/core/src/alphabet.ts';
import {
  cleanPiece,
  splitHeadword,
  RejectLog,
  type CleanWord,
  type RejectReason,
} from './clean.ts';

const PIPELINE_DIR = path.resolve(import.meta.dirname, '..');

function argValue(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return hit ? path.resolve(hit.slice(prefix.length)) : fallback;
}

const RAW_DIR = argValue('raw', path.join(PIPELINE_DIR, 'data/raw'));
const OUT_DIR = argValue('out', path.join(PIPELINE_DIR, 'output'));

const V1_TARGET_MIN = 5000;
const V1_TARGET_MAX = 8000;

// ---------------------------------------------------------------- types

export interface WordRecord extends CleanWord {
  pos: string[];
  gloss: string | null;
}

type SourceStatus = 'ok' | 'missing';
type LicenceStatus = 'clear' | 'check' | 'unknown';

interface KaikkiResult {
  status: SourceStatus;
  kind: 'headwords';
  name: string;
  licence: string;
  licenceStatus: LicenceStatus;
  url: string;
  files: string[];
  bytes: number | null;
  sha256: string | null;
  rawEntries: number;
  usableWords: number;
  usableWithGloss: number;
  byPos: Record<string, number>;
  rejected: ReturnType<RejectLog['toJSON']>;
  sample: string[];
  note: string;
}

interface CorpusResult {
  id: string;
  status: SourceStatus;
  kind: 'wordlist' | 'lines' | 'opus-zip' | 'jsonl-text';
  name: string;
  licence: string;
  licenceStatus: LicenceStatus;
  url: string;
  files: string[];
  bytes: number | null;
  sha256: string | null;
  rawUnits: number; // documents, lines or word-list entries read
  rawWordTokens: number; // Latin word tokens seen in text sources
  rawUniqueForms: number; // distinct usable forms seen at least once
  minCount: number; // minimum count for a web word to count as usable
  usableWords: number;
  rejected: ReturnType<RejectLog['toJSON']>;
  sample: string[]; // first few usable words
  topWords: string[]; // 10 most frequent usable words
  note: string;
}

export interface CorpusSpec {
  id: string;
  name: string;
  licence: string;
  licenceStatus: LicenceStatus;
  url: string;
  kind: CorpusResult['kind'];
  files: string[];
  match?: RegExp;
  /** JSON field that holds the text (jsonl-text only). */
  jsonField?: string;
  /** Leipzig sentence files start with "id<TAB>sentence". */
  stripLeadingId?: boolean;
  /** Web-crawl source: keep only word forms seen at least `minCount` times per file. */
  web?: boolean;
  minCount?: number;
  note: string;
  missingNote: string;
}

// ---------------------------------------------------------------- sources

const KAIKKI_URL = 'https://kaikki.org/dictionary/Shona/kaikki.org-dictionary-Shona.jsonl';

export const CORPUS_SPECS: CorpusSpec[] = [
  {
    id: 'crubadan',
    name: 'Crúbadán (sna) word list',
    licence: 'CC BY 4.0',
    licenceStatus: 'clear',
    url: 'http://crubadan.org/files/sna.zip',
    kind: 'wordlist',
    files: ['sna.zip', 'crubadan-sna.txt', 'sna-wordlist.txt', 'sna-wordlist', 'crubadan-sna.zip'],
    match: /^sna[-_].*wordlist.*\.(txt|zip)$/i,
    note: 'Word list with counts. Uppercase entries and single-token entries are rejected per spec §12.2.',
    missingNote:
      'Not downloaded: crubadan.org timed out from the build VM on 2026-12-30; no archived copy of sna.zip exists. Save the zip as data/raw/sna.zip and rerun.',
  },
  {
    id: 'leipzig',
    name: 'Leipzig Corpora Collection (Shona)',
    licence: 'Leipzig terms (check current terms)',
    licenceStatus: 'check',
    url: 'https://downloads.wortschatz-leipzig.de/corpora/sna_web_2012_10K.tar.gz',
    kind: 'lines',
    files: ['sna_web_2012_10K.tar.gz', 'leipzig-sna-sentences.txt', 'leipzig-sna.txt'],
    match: /^sna_.*\.(txt|tar\.gz)$/i,
    stripLeadingId: true,
    note: 'Sentence corpus. Word tokens are lowercased and counted per occurrence.',
    missingNote:
      'Not downloaded: downloads.wortschatz-leipzig.de timed out from the build VM, and the Hugging Face Leipzig loader points back to that same host. Save a Shona corpus as data/raw/sna_*.tar.gz (or its *-sentences.txt) and rerun.',
  },
  {
    id: 'opus-bible-uedin',
    name: 'OPUS bible-uedin (en–sn)',
    licence: 'CC0 1.0',
    licenceStatus: 'clear',
    url: 'https://object.pouta.csc.fi/OPUS-bible-uedin/v1/moses/en-sn.txt.zip',
    kind: 'opus-zip',
    files: ['opus-bible-uedin.en-sn.zip'],
    note: 'Shona side of the aligned Bible sentences.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'opus-tatoeba',
    name: 'OPUS Tatoeba (en–sn)',
    licence: 'CC BY 2.0 FR',
    licenceStatus: 'clear',
    url: 'https://object.pouta.csc.fi/OPUS-Tatoeba/v2023-04-12/moses/en-sn.txt.zip',
    kind: 'opus-zip',
    files: ['opus-Tatoeba.en-sn.zip'],
    note: 'Shona side of Tatoeba example sentences.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'opus-translatewiki',
    name: 'OPUS translatewiki (en–sn)',
    licence: 'CC BY 3.0',
    licenceStatus: 'clear',
    url: 'https://object.pouta.csc.fi/OPUS-translatewiki/v2026-07-01/moses/en-sn.txt.zip',
    kind: 'opus-zip',
    files: ['opus-translatewiki.en-sn.zip'],
    note: 'Shona side of software interface strings (short phrases, few full words).',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'opus-wikimedia',
    name: 'OPUS wikimedia (en–sn)',
    licence: 'CC BY-SA 4.0',
    licenceStatus: 'clear',
    url: 'https://object.pouta.csc.fi/OPUS-wikimedia/v20260327/moses/en-sn.txt.zip',
    kind: 'opus-zip',
    files: ['opus-wikimedia.en-sn.zip'],
    note: 'Shona side of Wikimedia interface strings.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'opus-ccaligned',
    name: 'OPUS CCAligned (en–sn)',
    licence: 'Web sources; OPUS says "same licence as the original sources"',
    licenceStatus: 'check',
    url: 'https://object.pouta.csc.fi/OPUS-CCAligned/v1/moses/en-sn.txt.zip',
    kind: 'opus-zip',
    files: ['opus-CCAligned.en-sn.zip'],
    note: 'Shona side of web-crawled sentence pairs. Check source licences before shipping a shipped build that uses these words.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'wikipedia-shona',
    name: 'Shona Wikipedia plain-text dump',
    licence: 'CC BY-SA 4.0 (Wikimedia text)',
    licenceStatus: 'clear',
    url: 'https://huggingface.co/datasets/ffatty/plaintext-wikipedia-full-shona',
    kind: 'lines',
    files: ['snwiki_01_of_01.txt.gz'],
    note: 'Plain text of sn.wikipedia.org articles (CC BY-SA). Web text: many inflected forms and names.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'madlad-sn-clean',
    name: 'MADLAD-400 clean Shona (sn)',
    licence: 'ODC-BY',
    licenceStatus: 'clear',
    url: 'https://huggingface.co/datasets/allenai/MADLAD-400',
    kind: 'jsonl-text',
    files: ['madlad-sn-clean.jsonl.gz'],
    jsonField: 'text',
    web: true,
    minCount: 3,
    note: 'Clean, document-level web text from Common Crawl. Contains ads, foreign text and inflected forms. Counts only word forms seen at least 3 times in the file.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'mc4-sn',
    name: 'mC4 Shona (sn)',
    licence: 'ODC-BY',
    licenceStatus: 'clear',
    url: 'https://huggingface.co/datasets/allenai/c4 (multilingual c4-sn shards)',
    kind: 'jsonl-text',
    files: [],
    match: /^c4-sn-\d{5}\.json\.gz$/,
    jsonField: 'text',
    web: true,
    minCount: 3,
    note: 'Web-crawl text. Noisy: many pages are not Shona. Counts only word forms seen at least 3 times in one shard; treat them as raw, not reviewed.',
    missingNote: 'Not downloaded. See url.',
  },
  {
    id: 'shona-speech',
    name: 'Shona speech transcripts (Professor/shona-speech-data)',
    licence: 'CC BY 4.0',
    licenceStatus: 'clear',
    url: 'https://huggingface.co/datasets/Professor/shona-speech-data',
    kind: 'jsonl-text',
    files: ['shona-speech-manifest.jsonl'],
    jsonField: 'text',
    note: 'Human-written transcripts of spoken prompts (descriptions of images). Spoken style, not dictionary headwords.',
    missingNote: 'Not downloaded. See url.',
  },
];

// ---------------------------------------------------------------- helpers

function sha256File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

export function listRawFiles(): string[] {
  if (!fs.existsSync(RAW_DIR)) return [];
  return fs.readdirSync(RAW_DIR).filter((f) => {
    try {
      return fs.statSync(path.join(RAW_DIR, f)).isFile();
    } catch {
      return false;
    }
  });
}

export function findNamed(files: string[], candidates: string[]): string | null {
  for (const name of candidates) {
    const hit = files.find((f) => f === name || f.toLowerCase() === name.toLowerCase());
    if (hit) return path.join(RAW_DIR, hit);
  }
  return null;
}

export function findMatching(files: string[], pattern?: RegExp): string[] {
  if (!pattern) return [];
  return files
    .filter((f) => pattern.test(f))
    .sort()
    .map((f) => path.join(RAW_DIR, f));
}

/** Async line iterator for plain text, gzip, or the text output of unzip/tar. */
export async function* iterateLines(file: string): AsyncGenerator<string> {
  const lower = file.toLowerCase();
  let input: NodeJS.ReadableStream;
  if (lower.endsWith('.gz')) {
    input = fs.createReadStream(file).pipe(zlib.createGunzip());
  } else if (lower.endsWith('.zip')) {
    const names = execFileSync('unzip', ['-Z1', file], { maxBuffer: 16 * 1024 * 1024 })
      .toString('utf8')
      .split(/\r?\n/)
      .filter(Boolean);
    const member = names.find((n) => /\.(sn|txt)$/i.test(n));
    if (!member) throw new Error(`No text member in ${file}`);
    input = Readable.from([execFileSync('unzip', ['-p', file, member], { maxBuffer: 1024 * 1024 * 256 }).toString('utf8')]);
  } else if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
    input = Readable.from([execFileSync('tar', ['-xzOf', file], { maxBuffer: 1024 * 1024 * 512 }).toString('utf8')]);
  } else {
    input = fs.createReadStream(file);
  }
  const rl = readline.createInterface({ input: input as NodeJS.ReadableStream, crlfDelay: Infinity });
  for await (const line of rl) yield line;
}

const WORD_RE = /[a-z'\u2019\u0060]+/g;

class WordBag {
  counts = new Map<string, { display: string; count: number }>();
  rejects = new RejectLog();
  rawTokens = 0;
  rawUnits = 0;
  rawUniqueForms = 0;
  cache = new Map<string, CleanWord | RejectReason>();
  // For web sources (minCount > 1): forms seen once wait here until they repeat.
  private seenOnce = new Set<string>();
  private minCount: number;

  constructor(minCount = 1) {
    this.minCount = minCount;
  }

  /** Add every Shona-like word in a block of text. Lowercases first (sentence capitals). */
  addText(text: string): void {
    if (this.cache.size > 300_000) this.cache.clear();
    const lower = text.toLowerCase();
    for (const match of lower.matchAll(WORD_RE)) {
      const raw = match[0];
      this.rawTokens += 1;
      let hit = this.cache.get(raw);
      if (hit === undefined) {
        const res = cleanPiece(raw, { rejectUppercase: false, rejectStopwords: true });
        hit = res.ok ? res.word : res.reason;
        this.cache.set(raw, hit);
        if (typeof hit === 'string') {
          // Count each rejected form once, not once per occurrence.
          this.rejects.add(hit, raw);
        }
      }
      if (typeof hit === 'string') continue;

      if (this.minCount <= 1) {
        const entry = this.counts.get(hit.key);
        if (entry) entry.count += 1;
        else this.counts.set(hit.key, { display: hit.display, count: 1 });
        continue;
      }

      // Web source: hold singletons in a cheap Set; promote only when they repeat.
      const entry = this.counts.get(hit.key);
      if (entry) {
        entry.count += 1;
      } else if (this.seenOnce.has(hit.key)) {
        this.seenOnce.delete(hit.key);
        this.counts.set(hit.key, { display: hit.display, count: 2 });
      } else {
        this.seenOnce.add(hit.key);
      }
    }
  }

  /** Distinct usable forms seen at least once (including singletons kept aside). */
  distinctForms(): number {
    return this.counts.size + this.seenOnce.size;
  }

  /** Keep only forms that reach minCount. */
  qualifying(): Map<string, { display: string; count: number }> {
    if (this.minCount <= 1) return this.counts;
    const out = new Map<string, { display: string; count: number }>();
    for (const [key, value] of this.counts) {
      if (value.count >= this.minCount) out.set(key, value);
    }
    return out;
  }
}

// ---------------------------------------------------------------- Kaikki

interface KaikkiRow {
  word?: string;
  pos?: string;
  senses?: Array<{ glosses?: string[] }>;
}

export function auditKaikki(files: string[]): { result: KaikkiResult; words: Map<string, WordRecord> } {
  const file = findNamed(files, ['kaikki-shona.jsonl', 'kaikki-shona.json', 'kaikki-shona.jsonl.gz']);
  const words = new Map<string, WordRecord>();
  const rejects = new RejectLog();
  const byPos = new Map<string, number>();

  if (!file) {
    return {
      result: {
        status: 'missing',
        kind: 'headwords',
        name: 'Kaikki / Wiktionary (Shona)',
        licence: 'CC BY-SA 3.0',
        licenceStatus: 'clear',
        url: KAIKKI_URL,
        files: [],
        bytes: null,
        sha256: null,
        rawEntries: 0,
        usableWords: 0,
        usableWithGloss: 0,
        byPos: {},
        rejected: rejects.toJSON(),
        sample: [],
        note: `File not found in ${RAW_DIR}. Download ${KAIKKI_URL}`,
      },
      words,
    };
  }

  let rawEntries = 0;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row: KaikkiRow;
    try {
      row = JSON.parse(line) as KaikkiRow;
    } catch {
      rejects.add('characters', line.slice(0, 40));
      continue;
    }
    rawEntries += 1;
    const rawWord = row.word ?? '';
    const gloss =
      row.senses?.find((s) => s.glosses && s.glosses.length > 0)?.glosses?.[0] ?? null;

    for (const piece of splitHeadword(rawWord)) {
      const res = cleanPiece(piece, { rejectUppercase: true, rejectStopwords: true });
      if (!res.ok) {
        rejects.add(res.reason, rawWord);
        continue;
      }
      const existing = words.get(res.word.key);
      if (existing) {
        if (row.pos && !existing.pos.includes(row.pos)) existing.pos.push(row.pos);
        if (!existing.gloss && gloss) existing.gloss = gloss;
      } else {
        words.set(res.word.key, { ...res.word, pos: row.pos ? [row.pos] : [], gloss });
      }
      if (row.pos) byPos.set(row.pos, (byPos.get(row.pos) ?? 0) + 1);
    }
  }

  const usable = [...words.values()];
  const result: KaikkiResult = {
    status: 'ok',
    kind: 'headwords',
    name: 'Kaikki / Wiktionary (Shona)',
    licence: 'CC BY-SA 3.0',
    licenceStatus: 'clear',
    url: KAIKKI_URL,
    files: [path.relative(PIPELINE_DIR, file)],
    bytes: fs.statSync(file).size,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
    rawEntries,
    usableWords: usable.length,
    usableWithGloss: usable.filter((w) => w.gloss).length,
    byPos: Object.fromEntries([...byPos].sort((a, b) => b[1] - a[1])),
    rejected: rejects.toJSON(),
    sample: usable.slice(0, 25).map((w) => w.display),
    note: 'Headword rows from the English Wiktionary extract (Kaikki). Non-headword forms were not counted.',
  };
  return { result, words };
}

// ---------------------------------------------------------------- corpora

async function auditCorpus(
  spec: CorpusSpec,
  allFiles: string[],
): Promise<{ result: CorpusResult; counts: Map<string, { display: string; count: number }> }> {
  const files: string[] = [];
  const named = findNamed(allFiles, spec.files);
  if (named) files.push(named);
  for (const extra of findMatching(allFiles, spec.match)) {
    if (!files.includes(extra)) files.push(extra);
  }

  const counts = new Map<string, { display: string; count: number }>();
  const minCount = spec.minCount ?? 1;

  if (files.length === 0) {
    return {
      result: {
        id: spec.id,
        status: 'missing',
        kind: spec.kind,
        name: spec.name,
        licence: spec.licence,
        licenceStatus: spec.licenceStatus,
        url: spec.url,
        files: [],
        bytes: null,
        sha256: null,
        rawUnits: 0,
        rawWordTokens: 0,
        rawUniqueForms: 0,
        minCount,
        usableWords: 0,
        rejected: new RejectLog().toJSON(),
        sample: [],
        topWords: [],
        note: spec.missingNote,
      },
      counts,
    };
  }

  let rawUnits = 0;
  let rawWordTokens = 0;
  let rawUniqueForms = 0;
  const rejects = new RejectLog();
  let bytes = 0;
  const hashes: string[] = [];

  for (const file of files) {
    bytes += fs.statSync(file).size;
    hashes.push(await sha256File(file));
    // One bag per file keeps memory flat for web dumps with many shards.
    const bag = new WordBag(minCount);

    if (spec.kind === 'wordlist') {
      for await (const line of iterateLines(file)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        bag.rawUnits += 1;
        const parts = trimmed.split(/\s+/);
        const rawWord = parts[0];
        const count = parts.length > 1 && /^\d+$/.test(parts[1]) ? Number(parts[1]) : 1;
        bag.rawTokens += count;
        for (const piece of splitHeadword(rawWord)) {
          const res = cleanPiece(piece, { rejectUppercase: true, rejectStopwords: true });
          if (!res.ok) {
            bag.rejects.add(res.reason, rawWord);
            continue;
          }
          const entry = bag.counts.get(res.word.key);
          if (entry) entry.count += count;
          else bag.counts.set(res.word.key, { display: res.word.display, count });
        }
      }
    } else if (spec.kind === 'jsonl-text') {
      for await (const line of iterateLines(file)) {
        if (!line.trim()) continue;
        let row: Record<string, unknown>;
        try {
          row = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }
        const value = row[spec.jsonField ?? 'text'];
        if (typeof value !== 'string' || value.length === 0) continue;
        bag.rawUnits += 1;
        bag.addText(value);
      }
    } else {
      // 'lines' and 'opus-zip': one sentence or line per line of the text file.
      for await (const line of iterateLines(file)) {
        if (!line.trim()) continue;
        bag.rawUnits += 1;
        let text = line;
        if (spec.stripLeadingId) {
          const tab = line.indexOf('\t');
          if (tab >= 0) text = line.slice(tab + 1);
        }
        bag.addText(text);
      }
    }

    rawUnits += bag.rawUnits;
    rawWordTokens += bag.rawTokens;
    rawUniqueForms += bag.distinctForms();
    rejects.merge(bag.rejects);
    for (const [key, value] of bag.qualifying()) {
      const entry = counts.get(key);
      if (entry) entry.count += value.count;
      else counts.set(key, { display: value.display, count: value.count });
    }
    // Drop this file's bag before reading the next one.
    bag.rawUnits = 0;
  }

  const sorted = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  const result: CorpusResult = {
    id: spec.id,
    status: 'ok',
    kind: spec.kind,
    name: spec.name,
    licence: spec.licence,
    licenceStatus: spec.licenceStatus,
    url: spec.url,
    files: files.map((f) => path.relative(PIPELINE_DIR, f)),
    bytes,
    sha256: hashes.length === 1 ? hashes[0] : `${hashes.length} files; joined hash ${crypto.createHash('sha256').update(hashes.join('')).digest('hex')}`,
    rawUnits,
    rawWordTokens,
    rawUniqueForms,
    minCount,
    usableWords: counts.size,
    rejected: rejects.toJSON(),
    sample: sorted.slice(0, 12).map(([, v]) => v.display),
    topWords: sorted.slice(0, 10).map(([, v]) => `${v.display} (${v.count})`),
    note: spec.note,
  };
  return { result, counts };
}

// ---------------------------------------------------------------- report

function main(): void {
  void run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}

async function run(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const allFiles = listRawFiles();

  const kaikki = auditKaikki(allFiles);
  const corpusResults: CorpusResult[] = [];
  const corpusCounts = new Map<string, Map<string, { display: string; count: number }>>();
  for (const spec of CORPUS_SPECS) {
    const { result, counts } = await auditCorpus(spec, allFiles);
    corpusResults.push(result);
    corpusCounts.set(spec.id, counts);
  }

  // Union of usable corpus words. "clear" excludes sources whose licence needs a check.
  interface UnionEntry {
    display: string;
    count: number;
    sources: Set<string>;
  }
  const unionAll = new Map<string, UnionEntry>();
  const unionClear = new Map<string, UnionEntry>();
  const unionClearCore = new Map<string, UnionEntry>(); // clear-licence, non-web sources
  const webIds = new Set(CORPUS_SPECS.filter((s) => s.web).map((s) => s.id));
  for (const res of corpusResults) {
    if (res.status !== 'ok') continue;
    for (const [key, { display, count }] of corpusCounts.get(res.id) ?? []) {
      const add = (union: Map<string, UnionEntry>) => {
        const e = union.get(key);
        if (e) {
          e.count += count;
          e.sources.add(res.id);
        } else {
          union.set(key, { display, count, sources: new Set([res.id]) });
        }
      };
      add(unionAll);
      if (res.licenceStatus === 'clear') {
        add(unionClear);
        if (!webIds.has(res.id)) add(unionClearCore);
      }
    }
  }

  const kaikkiWords = [...kaikki.words.values()];
  const kaikkiIn = (union: Map<string, UnionEntry>) => kaikkiWords.filter((w) => union.has(w.key)).length;
  const presentSources = corpusResults.filter((r) => r.status === 'ok');
  const corpusWordsAll = unionAll.size;
  const corpusWordsClear = unionClear.size;

  const inTwoPlus = [...unionClear.values()].filter((v) => v.sources.size >= 2).length;
  const inThreePlus = [...unionClear.values()].filter((v) => v.sources.size >= 3).length;
  const overlap = {
    presentSources: presentSources.map((r) => r.id),
    missingSources: corpusResults.filter((r) => r.status === 'missing').map((r) => r.id),
    corpusWordsAll,
    corpusWordsClear,
    corpusWordsClearCore: unionClearCore.size,
    corpusWordsInTwoPlusClearSources: inTwoPlus,
    corpusWordsInThreePlusClearSources: inThreePlus,
    kaikkiUsableInCorpusAll: kaikkiIn(unionAll),
    kaikkiUsableInCorpusClear: kaikkiIn(unionClear),
    kaikkiUsableInCorpusClearCore: kaikkiIn(unionClearCore),
    kaikkiGlossedInCorpusAll: kaikkiWords.filter((w) => w.gloss && unionAll.has(w.key)).length,
    kaikkiGlossedInCorpusClear: kaikkiWords.filter((w) => w.gloss && unionClear.has(w.key)).length,
    kaikkiGlossedInCorpusClearCore: kaikkiWords.filter((w) => w.gloss && unionClearCore.has(w.key)).length,
    clearCorpusWordsWithoutKaikkiGloss: corpusWordsClear - kaikkiIn(unionClear),
    note: 'Corpus words are raw forms from text. They include inflected verbs, names, foreign words and OCR/typing noise. They need curator review and a gloss before they can ship in v1.0.',
  };

  const report = {
    generatedAt: new Date().toISOString(),
    alphabetSize: CANDIDATE_ALPHABET.size,
    rawDir: path.relative(path.resolve(PIPELINE_DIR, '../..'), RAW_DIR),
    sources: {
      kaikki: kaikki.result,
      corpora: corpusResults,
    },
    overlap,
    verdict: {
      v1TargetMin: V1_TARGET_MIN,
      v1TargetMax: V1_TARGET_MAX,
      glossedUsableWordsNow: kaikki.result.usableWithGloss,
      corpusUsableWordsClear: corpusWordsClear,
      corpusUsableWordsAll: corpusWordsAll,
      corpusUsableWordsClearCore: unionClearCore.size,
      corpusWordsInTwoPlusClearSources: inTwoPlus,
      clearCorpusWordsWithoutKaikkiGloss: overlap.clearCorpusWordsWithoutKaikkiGloss,
    },
  };

  const jsonPath = path.join(OUT_DIR, 'audit-report.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n');

  // Kaikki word list for the reviewer.
  const kaikkiRows = [...kaikkiWords]
    .sort((a, b) => a.display.localeCompare(b.display))
    .map((w) => [w.display, w.tokens.join(' '), w.pos.join('/') || '-', w.gloss ?? ''].join('\t'));
  fs.writeFileSync(
    path.join(OUT_DIR, 'kaikki-usable-words.tsv'),
    ['display\ttokens\tpos\tgloss', ...kaikkiRows].join('\n') + '\n',
  );

  // Top corpus words (all sources that have a clear licence).
  const top = [...unionClear.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5000)
    .map(([key, v]) => [
      v.display,
      key.split('\u001f').join(' '),
      String(v.count),
      [...v.sources].sort().join(','),
    ].join('\t'));
  fs.writeFileSync(
    path.join(OUT_DIR, 'corpus-frequent-words.tsv'),
    ['display\ttokens\tcount\tsources', ...top].join('\n') + '\n',
  );

  // Markdown report.
  const md: string[] = [];
  md.push('# Lexicon Audit — Stage 0');
  md.push('');
  md.push(`Generated: ${report.generatedAt}`);
  md.push('');
  md.push('## Verdict');
  md.push('');
  md.push(`- Usable words from Kaikki (each with an English gloss): **${kaikki.result.usableWithGloss}**.`);
  md.push(
    `- Raw candidate word forms from clear-licence corpus sources: **${corpusWordsClear}** (${presentSources.filter((r) => r.licenceStatus === 'clear').length} sources). This is not a headword count: it includes inflected verbs, names and foreign noise.`,
  );
  md.push(`- Of those, seen in 2 or more clear sources: **${inTwoPlus}**; in 3 or more: **${inThreePlus}**.`);
  md.push(`- Clear-licence non-web sources only (OPUS, Wikipedia, speech): **${unionClearCore.size}** forms.`);
  md.push(`- Including sources whose licence needs a check: **${corpusWordsAll}** forms.`);
  md.push(
    `- Kaikki words seen in clear-licence corpora: **${overlap.kaikkiUsableInCorpusClear}** of ${kaikki.result.usableWords}.`,
  );
  md.push(
    `- Clear-licence corpus forms with no Kaikki gloss yet: **${overlap.clearCorpusWordsWithoutKaikkiGloss}**. These need a gloss and curator review before v1.0.`,
  );
  md.push(`- v1.0 target from the spec: ${V1_TARGET_MIN}–${V1_TARGET_MAX} words.`);
  md.push('');
  md.push('## Sources');
  md.push('');
  md.push('| Source | Licence | Status | Raw input | Distinct forms | Candidate forms | Notes |');
  md.push('|---|---|---|---|---|---|---|');
  md.push(
    `| ${kaikki.result.name} | ${kaikki.result.licence} | ${kaikki.result.status} | ${kaikki.result.rawEntries} entries | ${kaikki.result.usableWords} | ${kaikki.result.usableWords} (${kaikki.result.usableWithGloss} glossed) | ${kaikki.result.note} |`,
  );
  for (const r of corpusResults) {
    const raw = r.kind === 'wordlist' ? `${r.rawUnits} entries` : r.kind === 'opus-zip' ? `${r.rawUnits} pairs (Shona side)` : `${r.rawUnits} docs/lines`;
    const lic = r.licenceStatus === 'clear' ? r.licence : `${r.licence} **(check)**`;
    const usable = r.minCount > 1 ? `${r.usableWords} (count ≥ ${r.minCount})` : String(r.usableWords);
    md.push(`| ${r.name} | ${lic} | ${r.status} | ${raw} | ${r.rawUniqueForms || '—'} | ${usable} | ${r.note} |`);
  }
  md.push('');
  md.push('## Corpus sources in detail');
  md.push('');
  md.push('| Source | File size | Word tokens read | Top words | Rejected forms (by reason) | Missing note |');
  md.push('|---|---|---|---|---|---|');
  for (const r of corpusResults) {
    const rej = Object.entries(r.rejected.counts).map(([k, v]) => `${k} ${v}`).join(', ') || '—';
    md.push(
      `| ${r.id} | ${r.bytes ? `${(r.bytes / 1048576).toFixed(2)} MB` : '—'} | ${r.rawWordTokens || '—'} | ${r.topWords.join(', ') || '—'} | ${rej} | ${r.status === 'missing' ? r.note : ''} |`,
    );
  }
  md.push('');
  md.push('## Kaikki breakdown');
  md.push('');
  md.push(`- Rows: ${kaikki.result.rawEntries}; unique usable token keys: ${kaikki.result.usableWords}.`);
  md.push(`- With an English gloss: ${kaikki.result.usableWithGloss}.`);
  md.push(`- File: \`${kaikki.result.files[0] ?? 'none'}\` (sha256 \`${kaikki.result.sha256 ?? 'n/a'}\`).`);
  md.push('- Usable words by part of speech (before dedupe):');
  for (const [pos, count] of Object.entries(kaikki.result.byPos)) md.push(`  - ${pos}: ${count}`);
  md.push('- Rejected candidates:');
  if (Object.keys(kaikki.result.rejected.counts).length === 0) {
    md.push('  - none');
  } else {
    for (const [reason, count] of Object.entries(kaikki.result.rejected.counts)) {
      const examples = kaikki.result.rejected.examples[reason] ?? [];
      md.push(`  - ${reason}: ${count} — examples: ${examples.map((e) => `\`${e}\``).join(', ')}`);
    }
  }
  md.push('');
  md.push('## Method');
  md.push('');
  md.push('- Alphabet: 49 candidate units from spec §2.2. Longest-match tokeniser (3 → 2 → 1).');
  md.push('- Filters from spec §12.2: uppercase in the original (Kaikki and Crúbadán only), l/x/q, non a-z/ apostrophe characters, URL/HTML, repeated runs over 3, English stopwords, failed tokenisation, fewer than 2 or more than 15 tokens.');
  md.push('- Text corpora are lowercased first, because sentences start with a capital letter.');
  md.push('- Tone marks are removed before checking ("fá" → "fa"). Headwords are split on spaces and hyphens.');
  md.push('- Dedupe by `token_key` (tokens joined by U+001F).');
  md.push('- Corpus counts count word forms, not dictionary headwords. Web dumps (MADLAD, mC4) keep only forms seen at least 3 times in one file, to cut single-use noise and memory use.');
  md.push('');
  md.push('## Files');
  md.push('');
  md.push('- `output/audit-report.json` — full numbers, licences, file hashes.');
  md.push('- `output/kaikki-usable-words.tsv` — every usable Kaikki word with tokens, POS and gloss.');
  md.push('- `output/corpus-frequent-words.tsv` — top 5,000 clear-licence corpus word forms by total count.');
  fs.writeFileSync(path.join(OUT_DIR, 'audit-report.md'), md.join('\n') + '\n');

  console.log('Lexicon audit (stage 0)');
  console.log(`  Kaikki:   ${kaikki.result.rawEntries} entries -> ${kaikki.result.usableWords} usable (${kaikki.result.usableWithGloss} glossed)`);
  for (const r of corpusResults) {
    console.log(
      `  ${r.id.padEnd(20)} ${r.status === 'ok' ? `ok -> ${r.usableWords} usable` : 'missing'}${r.licenceStatus !== 'clear' ? ` [licence: ${r.licenceStatus}]` : ''}`,
    );
  }
  console.log(`  Corpus total (clear licence): ${corpusWordsClear}; all present sources: ${corpusWordsAll}`);
  console.log(`  Kaikki words in clear-licence corpus: ${overlap.kaikkiUsableInCorpusClear}/${kaikki.result.usableWords}`);
  console.log(`  Report: ${path.relative(process.cwd(), jsonPath)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
