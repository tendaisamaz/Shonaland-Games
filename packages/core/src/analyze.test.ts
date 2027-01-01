import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePlacement } from './analyze.ts';
import { makeLexicon, makeTile, TEST_TILESET, wordTiles } from './test-utils.ts';

test('valid word: score, word, no issues', () => {
  const lexicon = makeLexicon(['gore', 'mwana']);
  const placed = wordTiles('gore', 8, 7);
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, true);
  // The centre square doubles the word.
  assert.equal(result.score, 8);
  assert.equal(result.invalidWords.length, 0);
  assert.equal(result.issues.length, 0);
  assert.equal(result.invalidCells.length, 0);
  assert.equal(result.badgeWord, 'gore');
});

test('not in lexicon: points still count, word named, cells marked', () => {
  const lexicon = makeLexicon(['gore']);
  const placed = wordTiles('gore', 8, 7).map((tile) => ({ ...tile, token: tile.token }));
  // Change the last token to a letter not in the test word.
  placed[3] = { ...placed[3], token: 'a' };
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.equal(result.score, 8);
  assert.deepEqual(result.invalidWords, ['gora']);
  assert.ok(result.issues.some((issue) => issue.reason === 'NOT_IN_LEXICON' && issue.word === 'gora'));
  assert.equal(result.invalidCells.length, 4);
});

test('cross word invalid names the cross word', () => {
  const lexicon = makeLexicon(['gore', 'mwana']);
  const board = [makeTile(7, 9, 'm'), makeTile(9, 9, 'a'), makeTile(10, 9, 'n')];
  const placed = [makeTile(8, 8, 'g'), makeTile(8, 9, 'o')];
  // Horizontal main word is "go" (not a word), vertical cross word is "moan" (not in the test list).
  const result = analyzePlacement(placed, board, lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.ok(result.invalidWords.includes('go'));
  assert.ok(result.invalidWords.includes('moan'));
  assert.equal(result.score, 8);
});

test('disconnected tiles get red cells and Connect to a word', () => {
  const lexicon = makeLexicon(['gore']);
  const board = [makeTile(1, 1, 'a'), makeTile(1, 2, 'a')];
  const placed = wordTiles('gore', 8, 7);
  const result = analyzePlacement(placed, board, lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  const issue = result.issues.find((item) => item.reason === 'DISCONNECTED');
  assert.ok(issue);
  assert.equal(issue?.message, 'Connect to a word');
  assert.equal(result.invalidCells.length, 4);
});

test('first move off centre gets Cover the centre star', () => {
  const lexicon = makeLexicon(['gore']);
  const placed = wordTiles('gore', 2, 2);
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.reason === 'OFF_CENTRE' && issue.message === 'Cover the centre star'));
});

test('gap gets Fill the gap', () => {
  const lexicon = makeLexicon(['gore']);
  const placed = [makeTile(8, 7, 'g'), makeTile(8, 10, 'e')];
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.reason === 'GAP' && issue.message === 'Fill the gap'));
});

test('not in one line gets Tiles must be in one line', () => {
  const lexicon = makeLexicon(['gore']);
  const placed = [makeTile(8, 8, 'g'), makeTile(9, 9, 'o')];
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.equal(result.score, null);
  assert.ok(result.issues.some((issue) => issue.reason === 'NOT_IN_LINE' && issue.message === 'Tiles must be in one line'));
});

test('single tile with no neighbour gets Word is too short', () => {
  const lexicon = makeLexicon(['gore']);
  const placed = [makeTile(8, 8, 'g')];
  const result = analyzePlacement(placed, [], lexicon, TEST_TILESET);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.reason === 'TOO_SHORT' && issue.message === 'Word is too short'));
});
