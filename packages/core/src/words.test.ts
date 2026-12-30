import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractWords } from './words.ts';
import { makeTile, wordTiles } from './test-utils.ts';

test('single placed tile forms words on both axes', () => {
  const board = [
    makeTile(8, 9, 'o', { placedOnTurn: 1 }),
    makeTile(9, 8, 'a', { placedOnTurn: 1 }),
  ];
  const placed = [makeTile(8, 8, 'g', { placedOnTurn: 2 })];
  const words = extractWords(placed, board);

  assert.equal(words.length, 2);
  const byAxis = Object.fromEntries(words.map((word) => [word.axis, word]));
  assert.equal(byAxis.H.text, 'go');
  assert.equal(byAxis.V.text, 'ga');
  assert.equal(byAxis.H.cells[0].isNewlyPlaced, true);
  assert.equal(byAxis.H.cells[1].isNewlyPlaced, false);
  assert.equal(byAxis.H.cells[1].token, 'o');
});

test('single placed tile with no neighbour extracts no word', () => {
  assert.deepEqual(extractWords([makeTile(8, 8, 'g')], []), []);
});

test('multiple placed tiles extract the main word and each cross-word', () => {
  const board = [
    makeTile(9, 8, 'o'), makeTile(10, 8, 'r'), makeTile(11, 8, 'e'),
    makeTile(9, 10, 'u'), makeTile(10, 10, 'd'), makeTile(11, 10, 'o'),
  ];
  const placed = wordTiles('gore', 8, 8, { placedOnTurn: 2 });
  const words = extractWords(placed, board);

  assert.equal(words.length, 3);
  assert.deepEqual(words.map((word) => `${word.axis}:${word.text}`), ['H:gore', 'V:gore', 'V:rudo']);
  assert.equal(words[1].tokenKey, 'g\u001fo\u001fr\u001fe');
});

test('a board that already includes placed tiles gives the same one main word', () => {
  const placed = wordTiles('gore', 8, 8, { placedOnTurn: 2 });
  const words = extractWords(placed, placed);

  assert.equal(words.length, 1);
  assert.equal(words[0].text, 'gore');
  assert.ok(words[0].cells.every((cell) => cell.isNewlyPlaced));
});

test('placed tiles in different rows and columns throw', () => {
  const placed = [makeTile(8, 8, 'g'), makeTile(9, 9, 'o')];
  assert.throws(() => extractWords(placed, []), /one line/);
});
