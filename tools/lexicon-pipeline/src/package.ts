// Phase 3 package stage: write lexicon.sqlite, tileset.json and manifest.json.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { validateManifest, type LexiconManifest } from '../../../packages/core/src/version.ts';
import type { EnrichedWord } from './types.ts';
import type { GeneratedTileset } from './tileset.ts';

export interface PackageOptions {
  outDir: string;
  version: string;
  buildDate: string;
  baseUrl: string;
  minAppVersion?: string;
  licence?: string;
  attributionUrl?: string;
  kaikkiSourceDate?: string;
}

export interface PackageResult {
  sqlitePath: string;
  tilesetPath: string;
  manifestPath: string;
  manifest: LexiconManifest;
  alphabetHash: string;
  tilesetHash: string;
}

const DEFAULT_MIN_APP_VERSION = '1.0.0';
const DEFAULT_LICENCE = 'DRAFT: pending licence review — see ATTRIBUTION.md';
const DEFAULT_ATTRIBUTION_URL = 'https://github.com/tendaisamaz/Shonaland-Games/blob/main/tools/lexicon-pipeline/ATTRIBUTION.md';
const DEFAULT_KAIKKI_DATE = '2026-12-30';

function sha256(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function packageLexicon(
  words: readonly EnrichedWord[],
  tileset: GeneratedTileset,
  opts: PackageOptions,
): PackageResult {
  fs.mkdirSync(opts.outDir, { recursive: true });

  const alphabetHash = sha256(tileset.alphabet.join('\n') + '\n');
  const tilesetPath = path.join(opts.outDir, 'tileset.json');
  const tilesetJson = JSON.stringify(tileset, null, 2) + '\n';
  fs.writeFileSync(tilesetPath, tilesetJson);
  const tilesetHash = sha256(tilesetJson);

  const sqlitePath = path.join(opts.outDir, 'lexicon.sqlite');
  const tmpPath = `${sqlitePath}.tmp`;
  fs.rmSync(tmpPath, { force: true });
  const ordered = [...words].sort((a, b) =>
    a.frequencyRank - b.frequencyRank || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0),
  );
  const licence = opts.licence ?? DEFAULT_LICENCE;
  const attributionUrl = opts.attributionUrl ?? DEFAULT_ATTRIBUTION_URL;
  const minAppVersion = opts.minAppVersion ?? DEFAULT_MIN_APP_VERSION;
  const kaikkiSourceDate = opts.kaikkiSourceDate ?? DEFAULT_KAIKKI_DATE;
  const db = new DatabaseSync(tmpPath);
  try {
    db.exec(`
      CREATE TABLE words (
        id INTEGER PRIMARY KEY,
        token_key TEXT NOT NULL UNIQUE,
        display TEXT NOT NULL,
        definition_shona TEXT,
        definition_english TEXT,
        part_of_speech TEXT,
        noun_class TEXT,
        example_sentence TEXT,
        audio_ref TEXT,
        frequency_rank INTEGER NOT NULL,
        source TEXT NOT NULL,
        is_curated INTEGER DEFAULT 0,
        is_ideophone INTEGER DEFAULT 0,
        review_status TEXT DEFAULT 'unreviewed'
      );
      CREATE INDEX idx_freq ON words(frequency_rank);
      CREATE TABLE lexicon_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);

    const insertWord = db.prepare(`
      INSERT INTO words (
        token_key, display, definition_shona, definition_english, part_of_speech,
        noun_class, example_sentence, audio_ref, frequency_rank, source,
        is_curated, is_ideophone, review_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN');
    try {
      for (const word of ordered) {
        insertWord.run(
          word.tokenKey,
          word.word,
          null,
          nullable(word.gloss),
          nullable(word.pos),
          nullable(word.nounClass),
          nullable(word.exampleSentence),
          null,
          word.frequencyRank,
          word.sources.length > 0 ? word.sources.join(';') : 'unknown',
          word.isCurated ? 1 : 0,
          word.isIdeophone ? 1 : 0,
          word.reviewStatus,
        );
      }

      const meta: Array<[string, string]> = [
        ['version', opts.version],
        ['tile_set_version', tileset.version],
        ['schema_version', '1'],
        ['build_date', opts.buildDate],
        ['word_count', String(ordered.length)],
        ['reviewed_words', String(ordered.filter((w) => w.reviewStatus === 'reviewed').length)],
        ['unglossed_words', String(ordered.filter((w) => w.gloss.trim() === '').length)],
        ['alphabet_hash', alphabetHash],
        ['tileset_hash', tilesetHash],
        ['source_crubadan_version', 'unavailable'],
        ['source_kaikki_date', kaikkiSourceDate],
        ['licence', licence],
        ['attribution_url', attributionUrl],
        ['gloss_source', 'Kaikki / English Wiktionary (CC BY-SA 3.0)'],
      ];
      const insertMeta = db.prepare('INSERT INTO lexicon_meta (key, value) VALUES (?, ?)');
      for (const [key, value] of meta) insertMeta.run(key, value);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }
  fs.rmSync(sqlitePath, { force: true });
  fs.renameSync(tmpPath, sqlitePath);

  const sqliteBytes = fs.readFileSync(sqlitePath);
  const sqliteHash = sha256(sqliteBytes);
  const baseUrl = opts.baseUrl.replace(/\/+$/, '');
  const manifest: LexiconManifest = {
    schemaVersion: 1,
    version: opts.version,
    tileSetVersion: tileset.version,
    buildDate: opts.buildDate,
    wordCount: ordered.length,
    alphabetHash,
    tilesetHash,
    sha256: sqliteHash,
    sizeBytes: sqliteBytes.length,
    minAppVersion,
    downloadUrl: `${baseUrl}/${encodeURIComponent(opts.version)}/lexicon.sqlite`,
    licence,
    attributionUrl,
  };

  const manifestErrors = validateManifest(manifest);
  if (manifestErrors.length > 0) {
    throw new Error(`Manifest is invalid: ${manifestErrors.join('; ')}`);
  }
  const manifestPath = path.join(opts.outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  return { sqlitePath, tilesetPath, manifestPath, manifest, alphabetHash, tilesetHash };
}
