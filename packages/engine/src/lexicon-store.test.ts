import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { LexiconManifest } from '../../core/src/version.ts';
import { LocalLexiconStore, checkManifest, verifyLexiconFile } from './lexicon-store.ts';

interface FixtureOptions {
  version: string;
  tileSetVersion: string;
  wordCount?: number;
  schemaVersion?: string;
  metaOverrides?: Record<string, string | null>;
}

function makeTempRoot(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shona-lexicon-store-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

function writeSqlite(filePath: string, opts: FixtureOptions): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.rmSync(filePath, { force: true });
  const wordCount = opts.wordCount ?? 2;
  const db = new DatabaseSync(filePath);
  try {
    db.exec(`
      CREATE TABLE words (
        id INTEGER PRIMARY KEY,
        token_key TEXT NOT NULL UNIQUE,
        display TEXT NOT NULL
      );
      CREATE TABLE lexicon_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    const insertWord = db.prepare('INSERT INTO words (token_key, display) VALUES (?, ?)');
    for (let i = 0; i < wordCount; i++) insertWord.run(`word-${i}`, `word${i}`);

    const meta: Record<string, string | null> = {
      schema_version: opts.schemaVersion ?? '1',
      version: opts.version,
      tile_set_version: opts.tileSetVersion,
      word_count: String(wordCount),
      ...opts.metaOverrides,
    };
    const insertMeta = db.prepare('INSERT INTO lexicon_meta (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(meta)) {
      if (value !== null) insertMeta.run(key, value);
    }
  } finally {
    db.close();
  }
}

function manifestFor(filePath: string, opts: FixtureOptions & { minAppVersion?: string }): LexiconManifest {
  const bytes = fs.readFileSync(filePath);
  const wordCount = opts.wordCount ?? 2;
  return {
    schemaVersion: 1,
    version: opts.version,
    tileSetVersion: opts.tileSetVersion,
    buildDate: '2026-12-30',
    wordCount,
    alphabetHash: crypto.createHash('sha256').update('alphabet').digest('hex'),
    tilesetHash: crypto.createHash('sha256').update('tileset').digest('hex'),
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    sizeBytes: bytes.length,
    minAppVersion: opts.minAppVersion ?? '1.0.0',
    downloadUrl: `https://example.test/lexicon/${opts.version}/lexicon.sqlite`,
    licence: 'Test licence',
    attributionUrl: 'https://example.test/attribution',
  };
}

function makeBundled(root: string, opts: FixtureOptions & { minAppVersion?: string }) {
  const dir = path.join(root, 'baseline');
  const lexiconPath = path.join(dir, 'lexicon.sqlite');
  writeSqlite(lexiconPath, opts);
  const manifest = manifestFor(lexiconPath, opts);
  const manifestPath = path.join(dir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return { dir, lexiconPath, manifestPath, manifest };
}

function makeDownload(root: string, opts: FixtureOptions & { minAppVersion?: string }) {
  const dir = path.join(root, 'downloads');
  const filePath = path.join(dir, `${opts.version}-download.sqlite`);
  writeSqlite(filePath, opts);
  const manifest = manifestFor(filePath, opts);
  return { filePath, manifest };
}

function newStore(root: string, baselineDir: string): { store: LocalLexiconStore; storeDir: string; bundledDir: string } {
  return {
    store: new LocalLexiconStore({ storeDir: path.join(root, 'store'), bundledDir: baselineDir }),
    storeDir: path.join(root, 'store'),
    bundledDir: baselineDir,
  };
}

test('first launch uses the bundled baseline and verifies it', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store } = newStore(root.dir, baseline.dir);
    const active = store.getActive();
    assert.equal(active.version, '1.0.0');
    assert.equal(active.tileSetVersion, '1.0.0');
    assert.equal(active.source, 'bundled');
    assert.equal(active.lexiconPath, baseline.lexiconPath);
    assert.equal(active.manifestPath, baseline.manifestPath);
    assert.equal(store.getPrevious(), null);
    assert.deepEqual(store.getVersion('1.0.0'), active);
    assert.equal(store.getVersion('9.9.9'), null);
  } finally {
    root.cleanup();
  }
});

test('checkForUpdate checks the manifest, app version, update kind and frozen tile set', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store } = newStore(root.dir, baseline.dir);
    const next = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });

    const ok = store.checkForUpdate(next.manifest, '1.0.0');
    assert.equal(ok.valid, true);
    assert.deepEqual(ok.errors, []);
    assert.equal(ok.kind, 'compatible');
    assert.equal(ok.minAppOk, true);
    assert.equal(ok.canDownload, true);
    assert.equal(ok.currentVersion, '1.0.0');
    assert.equal(ok.availableVersion, '1.1.0');

    const same = store.checkForUpdate({ ...next.manifest, version: '1.0.0' }, '1.0.0');
    assert.equal(same.valid, true);
    assert.equal(same.kind, 'none');
    assert.equal(same.canDownload, false);

    const older = store.checkForUpdate({ ...next.manifest, version: '0.9.0' }, '1.0.0');
    assert.equal(older.kind, 'none');
    assert.equal(older.canDownload, false);

    const bad = store.checkForUpdate({ ...next.manifest, sha256: 'short' }, '1.0.0');
    assert.equal(bad.valid, false);
    assert.equal(bad.canDownload, false);
    assert.ok(bad.errors.some((error) => error.includes('sha256')));
    assert.equal(bad.availableVersion, null);

    const oldApp = store.checkForUpdate({ ...next.manifest, minAppVersion: '2.0.0' }, '1.0.0');
    assert.equal(oldApp.valid, true);
    assert.equal(oldApp.minAppOk, false);
    assert.equal(oldApp.canDownload, false);

    const movedTiles = store.checkForUpdate({ ...next.manifest, tileSetVersion: '1.1.0' }, '1.0.0');
    assert.equal(movedTiles.valid, false);
    assert.equal(movedTiles.canDownload, false);
    assert.ok(movedTiles.errors.some((error) => error.includes('tileSetVersion')));

    const breaking = store.checkForUpdate(
      { ...next.manifest, version: '2.0.0', tileSetVersion: '2.0.0' },
      '1.0.0',
    );
    assert.equal(breaking.valid, true);
    assert.equal(breaking.kind, 'breaking');
    assert.equal(breaking.canDownload, true);

    assert.equal(
      checkManifest(next.manifest, {
        currentVersion: '1.0.0',
        currentTileSetVersion: '1.0.0',
        appVersion: '1.0.0',
      }).canDownload,
      true,
    );
  } finally {
    root.cleanup();
  }
});

test('verifyLexiconFile checks hash, size, schema version and metadata', () => {
  const root = makeTempRoot();
  try {
    const good = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });
    assert.deepEqual(verifyLexiconFile(good.filePath, good.manifest), []);

    const badHash = verifyLexiconFile(good.filePath, { ...good.manifest, sha256: '0'.repeat(64) });
    assert.ok(badHash.some((error) => error.includes('SHA-256')));

    const badSize = verifyLexiconFile(good.filePath, { ...good.manifest, sizeBytes: good.manifest.sizeBytes + 1 });
    assert.ok(badSize.some((error) => error.includes('size')));

    const missing = verifyLexiconFile(path.join(root.dir, 'missing.sqlite'), good.manifest);
    assert.ok(missing.some((error) => error.includes('could not be read')));

    const badSchema = makeDownload(root.dir, {
      version: '1.2.0',
      tileSetVersion: '1.0.0',
      schemaVersion: '2',
    });
    const schemaErrors = verifyLexiconFile(badSchema.filePath, badSchema.manifest);
    assert.ok(schemaErrors.some((error) => error.includes('schema_version')));

    const badVersion = makeDownload(root.dir, {
      version: '1.3.0',
      tileSetVersion: '1.0.0',
      metaOverrides: { version: '9.9.9' },
    });
    const versionErrors = verifyLexiconFile(badVersion.filePath, badVersion.manifest);
    assert.ok(versionErrors.some((error) => error.includes('lexicon_meta version')));

    const invalidManifest = verifyLexiconFile(good.filePath, {});
    assert.ok(invalidManifest.length > 0);
  } finally {
    root.cleanup();
  }
});

test('install swaps in a newer lexicon, keeps the baseline as previous and persists', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store, storeDir } = newStore(root.dir, baseline.dir);
    const next = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });

    const result = store.install(next.manifest, next.filePath);
    assert.equal(result.status, 'installed');
    if (result.status !== 'installed') return;
    assert.equal(result.version, '1.1.0');
    assert.equal(result.previousVersion, '1.0.0');

    const active = store.getActive();
    assert.equal(active.version, '1.1.0');
    assert.equal(active.source, 'downloaded');
    assert.equal(fs.existsSync(active.lexiconPath), true);
    assert.equal(fs.existsSync(active.manifestPath), true);
    assert.deepEqual(verifyLexiconFile(active.lexiconPath, active.manifest), []);

    const previous = store.getPrevious();
    assert.ok(previous);
    assert.equal(previous.version, '1.0.0');
    assert.equal(previous.source, 'bundled');
    assert.equal(previous.lexiconPath, baseline.lexiconPath);
    assert.equal(store.getVersion('1.0.0')?.source, 'bundled');
    assert.equal(store.getVersion('1.1.0')?.source, 'downloaded');

    assert.equal(fs.existsSync(next.filePath), false, 'downloaded file is removed after copy');
    assert.deepEqual(fs.readdirSync(path.join(storeDir, 'tmp')), []);
    assert.equal(fs.existsSync(path.join(storeDir, 'state.json')), true);
    assert.equal(fs.existsSync(path.join(storeDir, 'state.json.tmp')), false);

    const reopened = new LocalLexiconStore({
      storeDir: path.join(root.dir, 'store'),
      bundledDir: baseline.dir,
    });
    assert.equal(reopened.getActive().version, '1.1.0');
    assert.equal(reopened.getActive().source, 'downloaded');
    assert.equal(reopened.getPrevious()?.version, '1.0.0');
    assert.equal(reopened.getPrevious()?.source, 'bundled');
  } finally {
    root.cleanup();
  }
});

test('install keeps only current and previous downloaded versions, including across a MAJOR update', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store, storeDir } = newStore(root.dir, baseline.dir);

    const first = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });
    const firstResult = store.install(first.manifest, first.filePath);
    assert.equal(firstResult.status, 'installed');

    const second = makeDownload(root.dir, { version: '1.2.0', tileSetVersion: '1.0.0' });
    const secondResult = store.install(second.manifest, second.filePath);
    assert.equal(secondResult.status, 'installed');
    assert.equal(store.getActive().version, '1.2.0');
    assert.equal(store.getPrevious()?.version, '1.1.0');
    assert.equal(store.getPrevious()?.source, 'downloaded');
    assert.equal(fs.existsSync(store.getPrevious()!.lexiconPath), true);
    assert.equal(store.getVersion('1.1.0')?.version, '1.1.0');
    assert.equal(store.getVersion('1.0.0')?.source, 'bundled');

    let downloaded = fs.readdirSync(path.join(storeDir, 'downloaded')).sort();
    assert.deepEqual(downloaded, ['1.1.0', '1.2.0']);

    const ignored = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });
    const ignoredResult = store.install(ignored.manifest, ignored.filePath);
    assert.equal(ignoredResult.status, 'ignored');
    if (ignoredResult.status === 'ignored') assert.equal(ignoredResult.reason, 'not-newer');
    assert.equal(store.getActive().version, '1.2.0');
    assert.equal(store.getPrevious()?.version, '1.1.0');

    const major = makeDownload(root.dir, { version: '2.0.0', tileSetVersion: '2.0.0' });
    const majorResult = store.install(major.manifest, major.filePath);
    assert.equal(majorResult.status, 'installed');
    assert.equal(store.getActive().version, '2.0.0');
    assert.equal(store.getActive().tileSetVersion, '2.0.0');
    assert.equal(store.getPrevious()?.version, '1.2.0');
    assert.equal(store.getVersion('1.0.0')?.source, 'bundled');
    assert.equal(store.getVersion('1.1.0'), null);
    downloaded = fs.readdirSync(path.join(storeDir, 'downloaded')).sort();
    assert.deepEqual(downloaded, ['1.2.0', '2.0.0']);

    const reopened = new LocalLexiconStore({
      storeDir: path.join(root.dir, 'store'),
      bundledDir: baseline.dir,
    });
    assert.equal(reopened.getActive().version, '2.0.0');
    assert.equal(reopened.getPrevious()?.version, '1.2.0');
    assert.equal(reopened.getVersion('1.2.0')?.source, 'downloaded');
    assert.equal(reopened.getVersion('1.0.0')?.source, 'bundled');
  } finally {
    root.cleanup();
  }
});

test('failed installs are rejected and keep the active and previous versions working', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store, storeDir } = newStore(root.dir, baseline.dir);
    const good = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });
    assert.equal(store.install(good.manifest, good.filePath).status, 'installed');

    // Bad SHA-256.
    const badHash = makeDownload(root.dir, { version: '1.2.0', tileSetVersion: '1.0.0' });
    const badHashManifest = { ...badHash.manifest, sha256: '0'.repeat(64) };
    const hashResult = store.install(badHashManifest, badHash.filePath);
    assert.equal(hashResult.status, 'rejected');
    if (hashResult.status === 'rejected') {
      assert.ok(hashResult.errors.some((error) => error.includes('SHA-256')));
    }
    assert.equal(fs.existsSync(badHash.filePath), false, 'bad download is deleted');
    assert.equal(store.getActive().version, '1.1.0');
    assert.equal(store.getPrevious()?.version, '1.0.0');
    assert.deepEqual(fs.readdirSync(path.join(storeDir, 'downloaded')), ['1.1.0']);
    assert.deepEqual(fs.readdirSync(path.join(storeDir, 'tmp')), []);

    // Partial (truncated) download.
    const partial = makeDownload(root.dir, { version: '1.2.0', tileSetVersion: '1.0.0' });
    const bytes = fs.readFileSync(partial.filePath);
    fs.writeFileSync(partial.filePath, bytes.subarray(0, Math.floor(bytes.length / 2)));
    const partialResult = store.install(partial.manifest, partial.filePath);
    assert.equal(partialResult.status, 'rejected');
    assert.equal(store.getActive().version, '1.1.0');
    assert.equal(fs.existsSync(partial.filePath), false);
    assert.deepEqual(fs.readdirSync(path.join(storeDir, 'tmp')), []);

    // Hash matches, but the SQLite schema version does not.
    const badSchema = makeDownload(root.dir, {
      version: '1.2.0',
      tileSetVersion: '1.0.0',
      schemaVersion: '2',
    });
    const schemaResult = store.install(badSchema.manifest, badSchema.filePath);
    assert.equal(schemaResult.status, 'rejected');
    if (schemaResult.status === 'rejected') {
      assert.ok(schemaResult.errors.some((error) => error.includes('schema_version')));
    }
    assert.equal(store.getActive().version, '1.1.0');
    assert.equal(fs.existsSync(badSchema.filePath), false);
    assert.deepEqual(fs.readdirSync(path.join(storeDir, 'downloaded')), ['1.1.0']);

    // A compatible update cannot change the tile set.
    const movedTiles = makeDownload(root.dir, { version: '1.2.0', tileSetVersion: '1.2.0' });
    const movedResult = store.install(movedTiles.manifest, movedTiles.filePath);
    assert.equal(movedResult.status, 'rejected');
    if (movedResult.status === 'rejected') {
      assert.ok(movedResult.errors.some((error) => error.includes('tileSetVersion')));
    }
    assert.equal(store.getActive().version, '1.1.0');
    assert.equal(store.getPrevious()?.version, '1.0.0');

    // A valid download still installs after the failures.
    const valid = makeDownload(root.dir, { version: '1.2.0', tileSetVersion: '1.0.0' });
    const validResult = store.install(valid.manifest, valid.filePath);
    assert.equal(validResult.status, 'installed');
    assert.equal(store.getActive().version, '1.2.0');
    assert.equal(store.getPrevious()?.version, '1.1.0');

    const reopened = new LocalLexiconStore({
      storeDir: path.join(root.dir, 'store'),
      bundledDir: baseline.dir,
    });
    assert.equal(reopened.getActive().version, '1.2.0');
    assert.equal(reopened.getPrevious()?.version, '1.1.0');
  } finally {
    root.cleanup();
  }
});

test('a corrupt downloaded active file falls back to the bundled baseline on open', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const { store } = newStore(root.dir, baseline.dir);
    const next = makeDownload(root.dir, { version: '1.1.0', tileSetVersion: '1.0.0' });
    assert.equal(store.install(next.manifest, next.filePath).status, 'installed');
    const activePath = store.getActive().lexiconPath;
    fs.writeFileSync(activePath, 'not a lexicon database');

    const reopened = new LocalLexiconStore({
      storeDir: path.join(root.dir, 'store'),
      bundledDir: baseline.dir,
    });
    assert.equal(reopened.getActive().version, '1.0.0');
    assert.equal(reopened.getActive().source, 'bundled');
    assert.equal(reopened.getPrevious(), null);
  } finally {
    root.cleanup();
  }
});

test('an invalid bundled baseline is rejected', () => {
  const root = makeTempRoot();
  try {
    const baseline = makeBundled(root.dir, { version: '1.0.0', tileSetVersion: '1.0.0' });
    const badManifest = { ...baseline.manifest, sha256: '0'.repeat(64) };
    fs.writeFileSync(baseline.manifestPath, JSON.stringify(badManifest));
    assert.throws(
      () => new LocalLexiconStore({ storeDir: path.join(root.dir, 'store'), bundledDir: baseline.dir }),
      /Bundled baseline is invalid/,
    );
  } finally {
    root.cleanup();
  }
});
