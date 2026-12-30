import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CANDIDATE_ALPHABET, tokenKey } from '../../../packages/core/src/alphabet.ts';
import { tokenise } from '../../../packages/core/src/tokenise.ts';
import {
  generateTileset,
  TOTAL_TILES,
  TOTAL_UNIT_TILES,
  MAX_UNIT_TILES,
  VOWELS,
  type GeneratedTileset,
} from './tileset.ts';
import { validateBuild, validateLexicon, validateT1, validateT2, validateT3 } from './validate.ts';
import type { EnrichedWord } from './types.ts';

const ALL_UNITS = [...CANDIDATE_ALPHABET];

function equalCounts(value = 10): Record<string, number> {
  return Object.fromEntries(ALL_UNITS.map((unit) => [unit, value]));
}

function goodTileset(): GeneratedTileset {
  return generateTileset(equalCounts(10), { version: '1.0.0-test' });
}

function makeWord(display: string, overrides: Partial<EnrichedWord> = {}): EnrichedWord {
  const tokens = tokenise(display) ?? [];
  return {
    word: display,
    tokens,
    tokensText: tokens.join(' '),
    tokenKey: tokenKey(tokens),
    pos: 'noun',
    partsOfSpeech: ['noun'],
    gloss: 'test gloss',
    frequencyCount: 10,
    frequencyRank: 1,
    sourceCount: 1,
    sources: ['test'],
    reviewStatus: 'unreviewed',
    isCurated: false,
    isIdeophone: false,
    nounClass: '',
    exampleSentence: '',
    ...overrides,
  };
}

test('tile set is deterministic and order independent', () => {
  const ascending = equalCounts(7);
  const reversed: Record<string, number> = {};
  for (const unit of [...ALL_UNITS].reverse()) reversed[unit] = 7;
  const a = generateTileset(ascending, { version: '1.0.0-test' });
  const b = generateTileset(reversed, { version: '1.0.0-test' });
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('tile set has 98 unit tiles, 2 blanks, bounds and vowel gate', () => {
  const tileset = goodTileset();
  assert.equal(tileset.alphabet.length, 49);
  assert.equal(tileset.blankCount, 2);
  assert.equal(tileset.unitTiles, 98);
  assert.equal(tileset.totalTiles, TOTAL_TILES);
  const counts = Object.values(tileset.counts);
  assert.equal(counts.reduce((sum, count) => sum + count, 0), TOTAL_UNIT_TILES);
  assert.equal(Math.min(...counts), 1);
  assert.ok(Math.max(...counts) <= MAX_UNIT_TILES);
  for (const unit of ALL_UNITS) {
    assert.ok(tileset.counts[unit] >= 1, `unit ${unit} needs at least one tile`);
    assert.ok(tileset.points[unit] >= 1, `unit ${unit} needs points`);
  }
  const vowelTiles = ALL_UNITS.filter((unit) => VOWELS.has(unit)).reduce(
    (sum, unit) => sum + tileset.counts[unit],
    0,
  );
  assert.equal(vowelTiles, 45);
  assert.equal(tileset.vowelShare, 0.45);
  assert.ok(tileset.vowelShare >= 0.38 && tileset.vowelShare <= 0.45);
  assert.equal(tileset.vowelsPerRack, 3.15);
  assert.equal(tileset.points["n'"], 8);
});

test('vowel gate rescales when vowels are too rare', () => {
  const counts = equalCounts(1000);
  for (const vowel of VOWELS) counts[vowel] = 1;
  const tileset = generateTileset(counts, { version: '1.0.0-test' });
  const vowelTiles = ALL_UNITS.filter((unit) => VOWELS.has(unit)).reduce(
    (sum, unit) => sum + tileset.counts[unit],
    0,
  );
  assert.equal(vowelTiles, 45);
  assert.equal(tileset.vowelShare, 0.45);
  assert.equal(Object.values(tileset.counts).reduce((sum, count) => sum + count, 0), 98);
});

test('vowel gate rescales when vowels are too common', () => {
  const counts = equalCounts(1);
  for (const vowel of VOWELS) counts[vowel] = 1000;
  const tileset = generateTileset(counts, { version: '1.0.0-test' });
  const vowelTiles = ALL_UNITS.filter((unit) => VOWELS.has(unit)).reduce(
    (sum, unit) => sum + tileset.counts[unit],
    0,
  );
  assert.equal(vowelTiles, 45);
  assert.equal(tileset.vowelShare, 0.45);
  assert.equal(Object.values(tileset.counts).reduce((sum, count) => sum + count, 0), 98);
});

test('tile count is capped at 14 and the total is still 98', () => {
  const counts = equalCounts(10);
  counts.a = 1_000_000;
  const tileset = generateTileset(counts, { version: '1.0.0-test' });
  assert.equal(tileset.counts.a, 14);
  assert.ok(Math.max(...Object.values(tileset.counts)) <= 14);
  assert.equal(Object.values(tileset.counts).reduce((sum, count) => sum + count, 0), 98);
});

test('points follow frequency tiers and n\' is fixed at 8', () => {
  const units = ['b', 'd', 'f', 'g', 'h', 'j', 'k', 'm'];
  const counts = { b: 600, d: 250, f: 100, g: 40, h: 5, j: 2, k: 2, m: 1 };
  const tileset = generateTileset(counts, { version: '1.0.0-test' });
  assert.deepEqual(tileset.alphabet, units);
  assert.equal(tileset.points.b, 1);
  assert.equal(tileset.points.m, 6);
  for (const unit of units) assert.ok([1, 2, 3, 4, 6].includes(tileset.points[unit]));
  assert.equal(goodTileset().points["n'"], 8);
});

test('tile set rejects an empty unit map', () => {
  assert.throws(() => generateTileset({}, { version: '1.0.0-test' }), /no units/);
});

test('T1-T3 and lexicon checks pass on a good build', () => {
  const tileset = goodTileset();
  const words = [makeWord('gore', { frequencyRank: 1 }), makeWord('chikoro', { frequencyRank: 2 })];
  const result = validateBuild(words, tileset, tileset.alphabet);
  assert.equal(result.ok, true);
  assert.deepEqual(result.all, []);
});

test('T1 reports unspellable words, stored token mismatch and units outside the alphabet', () => {
  const badWord = makeWord('gore', { tokens: ['g', 'o', 'r'], tokensText: 'g o r' });
  const unspellable = makeWord('logo', { tokens: ['l', 'o', 'g', 'o'], tokenKey: 'x' });
  const errors = validateT1([badWord, unspellable], ALL_UNITS);
  assert.ok(errors.some((e) => e.includes('cannot be tokenised')));
  assert.ok(errors.some((e) => e.includes('do not match the tokeniser')));

  const missingUnit = ALL_UNITS.filter((unit) => unit !== 'r');
  const unitErrors = validateT1([makeWord('gore')], missingUnit);
  assert.ok(unitErrors.some((e) => e.includes('not in the derived alphabet')));
});

test('T2 reports a missing count and a zero count', () => {
  const base = goodTileset();
  const missing = { ...base, counts: { ...base.counts } };
  delete missing.counts.a;
  assert.ok(validateT2(missing).some((e) => e.includes('has no tile count')));

  const zero = { ...base, counts: { ...base.counts, a: 0 } };
  assert.ok(validateT2(zero).some((e) => e.includes('need at least 1')));
});

test('T3 reports bad total, vowel share, tile cap, blank count and distinct units', () => {
  const base = goodTileset();

  const badTotal = { ...base, counts: { ...base.counts, a: base.counts.a - 1 } };
  assert.ok(validateT3(badTotal).some((e) => e.includes('unit tiles is 97')));

  const lowVowels = { ...base, counts: { ...base.counts, a: base.counts.a - 8, b: base.counts.b + 8 } };
  assert.ok(validateT3(lowVowels).some((e) => e.includes('vowel share')));

  const tooMany = { ...base, counts: { ...base.counts, b: 15 } };
  assert.ok(validateT3(tooMany).some((e) => e.includes('maximum is 14')));

  const wrongBlanks = { ...base, blankCount: 3 };
  assert.ok(validateT3(wrongBlanks).some((e) => e.includes('blank count')));

  const missingCount = { ...base, counts: { ...base.counts } };
  delete missingCount.counts.a;
  assert.ok(validateT3(missingCount).some((e) => e.includes('distinct units')));
});

test('T3 reports a derived alphabet that does not match the tile set', () => {
  const tileset = goodTileset();
  const words = [makeWord('gore')];
  const result = validateBuild(words, tileset, ALL_UNITS.filter((unit) => unit !== 'r'));
  assert.equal(result.ok, false);
  assert.ok(result.t3.some((e) => e.includes('derived alphabet')));
});

test('lexicon checks report duplicates, missing gloss and bad frequency rank', () => {
  const words = [
    makeWord('gore', { gloss: 'year' }),
    makeWord('gore', { gloss: 'year' }),
    makeWord('chikoro', { gloss: '  ', frequencyRank: 0 }),
  ];
  const errors = validateLexicon(words);
  assert.ok(errors.some((e) => e.includes('Duplicate token_key')));
  assert.ok(errors.some((e) => e.includes('Missing English gloss')));
  assert.ok(errors.some((e) => e.includes('Bad frequency rank')));
});

test('draft validation allows needs_gloss placeholders; strict mode requires gloss and POS', () => {
  const placeholder = makeWord('zero', {
    gloss: '',
    pos: '',
    partsOfSpeech: [],
    reviewStatus: 'needs_gloss',
  });
  assert.deepEqual(validateLexicon([placeholder]), []);
  const strict = validateLexicon([placeholder], { requireGloss: true });
  assert.ok(strict.some((e) => e.includes('Missing English gloss')));
  assert.ok(strict.some((e) => e.includes('Missing part of speech')));

  const glossOnly = makeWord('zero', {
    gloss: 'nothing',
    pos: '',
    partsOfSpeech: [],
    reviewStatus: 'unreviewed',
  });
  assert.deepEqual(validateLexicon([glossOnly]), []);
  assert.ok(validateLexicon([glossOnly], { requireGloss: true }).some((e) => e.includes('Missing part of speech')));
});
