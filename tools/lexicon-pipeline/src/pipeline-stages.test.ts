import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenise } from '../../../packages/core/src/tokenise.ts';
import { tokenKey } from '../../../packages/core/src/alphabet.ts';
import { CANDIDATE_ALPHABET } from '../../../packages/core/src/alphabet.ts';
import { parseCsv } from './csv.ts';
import { ingestReviewCsv } from './ingest.ts';
import { runTokeniseStage, tokeniseGateError } from './tokenise.ts';
import { deriveAlphabet } from './derive.ts';
import { enrichWords, normalisePos } from './enrich.ts';
import type { SourceWord, TokenisedWord } from './types.ts';

const HEADER = 'word,tokens,source_count,sources,corpus_count,upper_mid,lower,kaikki_pos,kaikki_gloss,review_decision,review_pos,review_gloss,review_note';

function csvLine(fields: Partial<Record<string, string | number>>): string {
  const order = HEADER.split(',');
  return order.map((name) => {
    const value = fields[name] ?? '';
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(',');
}

function reviewCsv(rows: Array<Partial<Record<string, string | number>>>): string {
  return [HEADER, ...rows.map(csvLine)].join('\n') + '\n';
}

function sourceWord(display: string, overrides: Partial<SourceWord> = {}): SourceWord {
  const tokens = tokenise(display) ?? [];
  return {
    word: display,
    tokenKey: tokenKey(tokens),
    pos: 'noun',
    gloss: 'test',
    frequencyCount: 10,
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

function tokenWord(display: string, overrides: Partial<TokenisedWord> = {}): TokenisedWord {
  const base = sourceWord(display, overrides);
  const tokens = tokenise(display) ?? [];
  return { ...base, tokens, tokensText: tokens.join(' '), ...overrides };
}

test('parseCsv reads quoted commas, quotes and newlines', () => {
  const rows = parseCsv('a,b,c\n"one, two","say ""hi""","line1\nline2"\n');
  assert.deepEqual(rows, [
    ['a', 'b', 'c'],
    ['one, two', 'say "hi"', 'line1\nline2'],
  ]);
});

test('ingest keeps glossed words and applies accept, fix and reject decisions', () => {
  const csv = reviewCsv([
    { word: 'gore', sources: 's1;s2', source_count: 2, corpus_count: 100, kaikki_pos: 'noun', kaikki_gloss: 'year, age' },
    { word: 'mwedzi', sources: 's1', source_count: 1, corpus_count: 50, kaikki_pos: 'noun', kaikki_gloss: 'moon', review_decision: 'accept', review_gloss: 'moon, month' },
    { word: 'nhau', sources: 's1', source_count: 1, corpus_count: 40, review_decision: 'fix', review_pos: 'noun', review_gloss: 'news, story' },
    { word: 'memo', sources: 's1', source_count: 1, corpus_count: 20, kaikki_pos: 'noun', kaikki_gloss: 'memo', review_decision: 'reject' },
    { word: 'zero', sources: 's1', source_count: 1, corpus_count: 10, kaikki_gloss: '' },
    { word: 'logo', sources: 's1', source_count: 1, corpus_count: 10, kaikki_pos: 'noun', kaikki_gloss: 'logo' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.words.map((w) => w.word), ['gore', 'mwedzi', 'nhau', 'zero']);
  assert.equal(result.stats.rowsRead, 6);
  assert.equal(result.stats.words, 4);
  assert.equal(result.stats.reviewed, 2);
  assert.equal(result.stats.unreviewed, 1);
  assert.equal(result.stats.needsGloss, 1);
  assert.equal(result.stats.missingGloss, 1);
  assert.equal(result.stats.missingPos, 1);
  assert.equal(result.stats.skippedByDecision.reject, 1);
  assert.equal(result.stats.cleanRejected, 1);

  const gore = result.words.find((w) => w.word === 'gore')!;
  assert.equal(gore.gloss, 'year, age');
  assert.equal(gore.reviewStatus, 'unreviewed');
  const mwedzi = result.words.find((w) => w.word === 'mwedzi')!;
  assert.equal(mwedzi.gloss, 'moon, month');
  assert.equal(mwedzi.reviewStatus, 'reviewed');
  assert.equal(mwedzi.isCurated, true);
  const nhau = result.words.find((w) => w.word === 'nhau')!;
  assert.equal(nhau.pos, 'noun');
  assert.equal(nhau.gloss, 'news, story');
  const zero = result.words.find((w) => w.word === 'zero')!;
  assert.equal(zero.reviewStatus, 'needs_gloss');
  assert.equal(zero.gloss, '');
  assert.equal(zero.pos, '');
});

test('ingest fails an accept decision that has no gloss', () => {
  const csv = reviewCsv([
    { word: 'zero', kaikki_pos: 'noun', kaikki_gloss: '', review_decision: 'accept', review_pos: 'noun' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.equal(result.words.length, 0);
  assert.ok(result.errors.some((e) => e.includes('English gloss')));
});

test('ingest applies a merge row to its target even when the merge row comes first', () => {
  const csv = reviewCsv([
    { word: 'bhatye', sources: 's1', source_count: 1, corpus_count: 5, kaikki_pos: 'noun', kaikki_gloss: 'jacket', review_decision: 'merge', review_note: 'merge into bhachi' },
    { word: 'bhachi', sources: 's1', source_count: 1, corpus_count: 541, kaikki_gloss: '' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.words.map((w) => w.word), ['bhachi']);
  const target = result.words[0];
  assert.equal(target.gloss, 'jacket');
  assert.equal(target.pos, 'noun');
  assert.equal(target.reviewStatus, 'unreviewed');
  assert.equal(result.stats.skippedByDecision.merge, 1);
});

test('ingest reports a merge row without a merge target', () => {
  const csv = reviewCsv([
    { word: 'bhatye', kaikki_pos: 'noun', kaikki_gloss: 'jacket', review_decision: 'merge', review_note: 'merge' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.equal(result.words.length, 0);
  assert.ok(result.errors.some((e) => e.includes('merge into')));
});

test('ingest keeps a gloss without a POS as an unreviewed draft word', () => {
  const csv = reviewCsv([
    { word: 'zero', sources: 's1', source_count: 1, corpus_count: 10, kaikki_gloss: 'nothing' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.deepEqual(result.errors, []);
  assert.equal(result.words.length, 1);
  assert.equal(result.words[0].gloss, 'nothing');
  assert.equal(result.words[0].pos, '');
  assert.equal(result.words[0].reviewStatus, 'unreviewed');
});

test('ingest merges duplicate token keys and keeps the higher corpus count', () => {
  const csv = reviewCsv([
    { word: 'gore', sources: 's1', source_count: 1, corpus_count: 100, kaikki_pos: 'noun', kaikki_gloss: 'year' },
    { word: 'gore', sources: 's2', source_count: 1, corpus_count: 250, kaikki_pos: 'noun', kaikki_gloss: 'year' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.equal(result.words.length, 1);
  assert.equal(result.stats.duplicates, 1);
  assert.equal(result.words[0].frequencyCount, 250);
  assert.deepEqual(result.words[0].sources, ['s1', 's2']);
  assert.equal(result.words[0].sourceCount, 2);
});

test('ingest reports an unknown review decision', () => {
  const csv = reviewCsv([
    { word: 'gore', kaikki_pos: 'noun', kaikki_gloss: 'year', review_decision: 'maybe' },
  ]);
  const result = ingestReviewCsv('test.csv', csv);
  assert.equal(result.words.length, 0);
  assert.ok(result.errors.some((e) => e.includes('unknown review_decision')));
});

test('tokenise stage logs failures and enforces the 1% failure gate', () => {
  const good = runTokeniseStage([sourceWord('gore'), sourceWord('chikoro')]);
  assert.deepEqual(good.failures, []);
  assert.equal(good.failureRate, 0);
  assert.equal(good.words.find((w) => w.word === 'gore')!.tokensText, 'g o r e');
  assert.equal(tokeniseGateError(good), null);

  const badWord = sourceWord('gore', {
    word: 'logo',
    tokenKey: 'x',
  });
  const bad = runTokeniseStage([badWord]);
  assert.equal(bad.failures.length, 1);
  assert.equal(bad.failures[0].reason, 'untokenisable');
  assert.equal(bad.failureRate, 1);
  assert.notEqual(tokeniseGateError(bad), null);

  assert.equal(tokeniseGateError({ words: good.words, failures: [{ word: 'x', reason: 'x' }], failureRate: 0.01, duplicates: 0 }), null);
  assert.notEqual(tokeniseGateError({ words: good.words, failures: [{ word: 'x', reason: 'x' }], failureRate: 0.02, duplicates: 0 }), null);
});

test('derive collects the units used and fails under 35 units', () => {
  assert.throws(
    () => deriveAlphabet([tokenWord('gore')], { weight: 'uniform' }),
    /at least 35/,
  );

  const words: TokenisedWord[] = [...CANDIDATE_ALPHABET].map((unit) => {
    const tokens = [unit, 'a'];
    return tokenWord('aa', { tokens, tokensText: 'a a', tokenKey: tokenKey(tokens) });
  });
  const derived = deriveAlphabet(words, { weight: 'uniform' });
  assert.equal(derived.units.length, 49);
  assert.equal(derived.counts.a, 49 * 1 + (CANDIDATE_ALPHABET.has('a') ? 1 : 0));
});

test('enrich normalises POS and assigns dense frequency ranks', () => {
  assert.deepEqual(normalisePos('verb/noun').parts, ['verb', 'noun']);
  assert.equal(normalisePos('adjective').normalized, 'adj');
  assert.throws(() => normalisePos('unknown'), /Unknown part of speech/);

  const words = [
    tokenWord('gore', { frequencyCount: 100, pos: 'noun' }),
    tokenWord('mwedzi', { frequencyCount: 100, pos: 'verb/noun' }),
    tokenWord('hazo', { frequencyCount: 50, pos: 'adjective' }),
  ];
  const enriched = enrichWords(words);
  assert.deepEqual(enriched.map((w) => [w.word, w.frequencyRank]), [
    ['gore', 1],
    ['mwedzi', 1],
    ['hazo', 2],
  ]);
  assert.equal(enriched.find((w) => w.word === 'mwedzi')!.pos, 'verb/noun');

  const draft = enrichWords([tokenWord('gore', { gloss: '', pos: '' })]);
  assert.equal(draft[0].gloss, '');
  assert.equal(draft[0].pos, '');
  assert.deepEqual(draft[0].partsOfSpeech, []);
  assert.throws(() => enrichWords([tokenWord('gore', { gloss: '', pos: '' })], { requireGloss: true }), /Missing English gloss/);
  const glossOnly = enrichWords([tokenWord('gore', { gloss: 'year', pos: '' })]);
  assert.equal(glossOnly[0].gloss, 'year');
  assert.equal(glossOnly[0].pos, '');
  assert.throws(() => enrichWords([tokenWord('gore', { gloss: 'year', pos: '' })], { requireGloss: true }), /Missing part of speech/);
  assert.throws(() => enrichWords([tokenWord('gore', { pos: 'weird' })]), /Unknown part of speech/);
});
