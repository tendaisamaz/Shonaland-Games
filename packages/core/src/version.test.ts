import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVersion,
  compareVersions,
  classifyLexiconUpdate,
  appSupportsManifest,
  validateManifest,
} from './version.ts';

const GOOD_MANIFEST = {
  schemaVersion: 1,
  version: '1.2.0',
  tileSetVersion: '1.0.0',
  buildDate: '2026-12-30',
  wordCount: 5000,
  alphabetHash: 'abc',
  tilesetHash: 'def',
  sha256: 'a'.repeat(64),
  sizeBytes: 1234,
  minAppVersion: '1.0.0',
  downloadUrl: 'https://example.com/lexicon.sqlite',
  licence: 'CC BY-SA 4.0',
  attributionUrl: 'https://example.com/attribution',
};

test('parseVersion reads major, minor and patch', () => {
  assert.deepEqual(parseVersion('2.10.3'), { major: 2, minor: 10, patch: 3 });
  assert.equal(parseVersion('1.0.0-beta.1').minor, 0);
  assert.throws(() => parseVersion('1.2'));
});

test('compareVersions orders versions', () => {
  assert.equal(compareVersions('1.2.0', '1.3.0'), -1);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
});

test('classifyLexiconUpdate follows major/minor/patch rules', () => {
  assert.equal(classifyLexiconUpdate('1.2.0', '1.2.0'), 'none');
  assert.equal(classifyLexiconUpdate('1.3.0', '1.2.0'), 'none');
  assert.equal(classifyLexiconUpdate('1.2.0', '1.2.1'), 'compatible');
  assert.equal(classifyLexiconUpdate('1.2.0', '1.3.0'), 'compatible');
  assert.equal(classifyLexiconUpdate('1.2.0', '2.0.0'), 'breaking');
});

test('appSupportsManifest checks the minimum app version', () => {
  assert.equal(appSupportsManifest('1.0.0', '1.1.0'), false);
  assert.equal(appSupportsManifest('1.2.0', '1.1.0'), true);
  assert.equal(appSupportsManifest('1.1.0', '1.1.0'), true);
});

test('validateManifest accepts a good manifest and reports bad fields', () => {
  assert.deepEqual(validateManifest(GOOD_MANIFEST), []);
  const bad = {
    ...GOOD_MANIFEST,
    version: 'one',
    sha256: 'short',
    downloadUrl: 'http://example.com/lexicon.sqlite',
    wordCount: -1,
  };
  const errors = validateManifest(bad);
  assert.ok(errors.some((e) => e.includes('version')));
  assert.ok(errors.some((e) => e.includes('sha256')));
  assert.ok(errors.some((e) => e.includes('https')));
  assert.ok(errors.some((e) => e.includes('wordCount')));
});
