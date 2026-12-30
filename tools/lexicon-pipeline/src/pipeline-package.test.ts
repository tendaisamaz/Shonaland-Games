import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { validateManifest } from '../../../packages/core/src/version.ts';
import { buildLexicon } from './build.ts';

const PIPELINE_DIR = path.resolve(import.meta.dirname, '..');
const GLOSSED = path.join(PIPELINE_DIR, 'output/curator-review-glossed.csv');
const NEEDS_GLOSS = path.join(PIPELINE_DIR, 'output/curator-review-needs-gloss.csv');

function sha256File(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

test('full build packages sqlite, tileset and manifest deterministically', () => {
  const dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'shona-lexicon-a-'));
  const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'shona-lexicon-b-'));
  try {
    const options = {
      inputPaths: [GLOSSED, NEEDS_GLOSS],
      version: '0.1.0-test',
      tileSetVersion: '0.1.0-test',
      buildDate: '2026-12-30',
      baseUrl: 'https://example.invalid/shona-lexicon',
    };
    const resultA = buildLexicon({ ...options, outDir: dirA });
    const resultB = buildLexicon({ ...options, outDir: dirB });

    assert.equal(resultA.validation.ok, true);
    assert.equal(resultA.words.length, 116777);
    assert.equal(resultA.stats.needsGloss, 116370);
    assert.equal(resultA.stats.missingGloss, 116370);
    assert.ok(resultA.derived.units.length >= 35 && resultA.derived.units.length <= 49);
    assert.equal(resultA.tileset.unitTiles, 98);
    assert.equal(resultA.tileset.blankCount, 2);

    for (const name of ['lexicon.sqlite', 'tileset.json', 'manifest.json', 'unrecognised.txt', 'lexicon-build-report.md']) {
      assert.ok(fs.existsSync(path.join(dirA, name)), `${name} should exist`);
    }
    const manifestText = fs.readFileSync(path.join(dirA, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestText);
    assert.deepEqual(validateManifest(manifest), []);
    assert.equal(manifest.version, '0.1.0-test');
    assert.equal(manifest.tileSetVersion, '0.1.0-test');
    assert.equal(manifest.wordCount, 116777);
    assert.equal(manifest.sha256, sha256File(path.join(dirA, 'lexicon.sqlite')));
    assert.equal(manifest.tilesetHash, sha256File(path.join(dirA, 'tileset.json')));
    assert.equal(manifest.sizeBytes, fs.statSync(path.join(dirA, 'lexicon.sqlite')).size);
    assert.equal(manifest.downloadUrl, 'https://example.invalid/shona-lexicon/0.1.0-test/lexicon.sqlite');

    const db = new DatabaseSync(path.join(dirA, 'lexicon.sqlite'));
    try {
      const count = db.prepare('SELECT COUNT(*) AS count FROM words').get() as { count: number };
      assert.equal(count.count, 116777);
      const placeholder = db.prepare('SELECT display, definition_english, part_of_speech, review_status FROM words WHERE display = ?').get('ari') as {
        display: string;
        definition_english: string | null;
        part_of_speech: string | null;
        review_status: string;
      };
      assert.equal(placeholder.definition_english, null);
      assert.equal(placeholder.part_of_speech, null);
      assert.equal(placeholder.review_status, 'needs_gloss');
      const gore = db.prepare('SELECT display, definition_english, part_of_speech, frequency_rank FROM words WHERE display = ?').get('gore') as {
        display: string;
        definition_english: string;
        part_of_speech: string;
        frequency_rank: number;
      };
      assert.equal(gore.definition_english, 'year');
      assert.equal(gore.part_of_speech, 'noun');
      assert.ok(gore.frequency_rank >= 1);
      const version = db.prepare('SELECT value FROM lexicon_meta WHERE key = ?').get('version') as { value: string };
      assert.equal(version.value, '0.1.0-test');
      const unglossed = db.prepare('SELECT value FROM lexicon_meta WHERE key = ?').get('unglossed_words') as { value: string };
      assert.equal(unglossed.value, '116370');
    } finally {
      db.close();
    }

    assert.equal(fs.readFileSync(path.join(dirA, 'unrecognised.txt'), 'utf8'), 'word\treason\n');

    // Determinism: same inputs and options give the same bytes.
    assert.equal(sha256File(path.join(dirA, 'lexicon.sqlite')), sha256File(path.join(dirB, 'lexicon.sqlite')));
    assert.equal(fs.readFileSync(path.join(dirA, 'tileset.json'), 'utf8'), fs.readFileSync(path.join(dirB, 'tileset.json'), 'utf8'));
    assert.equal(fs.readFileSync(path.join(dirA, 'manifest.json'), 'utf8'), fs.readFileSync(path.join(dirB, 'manifest.json'), 'utf8'));
    assert.equal(resultA.packageResult.manifest.sha256, resultB.packageResult.manifest.sha256);
    assert.match(fs.readFileSync(path.join(dirA, 'lexicon-build-report.md'), 'utf8'), /needs_gloss/);
  } finally {
    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });
  }
});
