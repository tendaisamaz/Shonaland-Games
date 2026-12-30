import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScore } from './score.ts';
import { extractWords } from './words.ts';
import { makeTile, TEST_TILESET, wordTiles } from './test-utils.ts';
import type { PlacedTile } from './tileset.ts';

function score(placed: readonly PlacedTile[], board: readonly PlacedTile[] = []): number {
  return computeScore(extractWords(placed, board), placed, TEST_TILESET);
}

test('single word with no premium square', () => {
  // chai on row 8, cols 5-7: no premium squares. ch = 3, a = 1, i = 1.
  assert.equal(score(wordTiles('chai', 8, 5)), 5);
});

test('chikoro worked example: centre DW plus DL on r', () => {
  // ch(8,8) DW, i(8,9), k(8,10), o(8,11), r(8,12) DL, o(8,13).
  // Letters: 3+1+1+1+(1*2)+1 = 9. Centre DW: 9*2 = 18.
  assert.equal(score(wordTiles('chikoro', 8, 8)), 18);
});

test('two DW squares in one word stack to x4', () => {
  // Word covers row 5, cols 5-11. Only (5,5) and (5,11) are premium (both DW).
  // The middle five tiles already exist; the two DW tiles are newly placed.
  const board = wordTiles('aaaaa', 5, 6, { placedOnTurn: 1 });
  const placed = [
    makeTile(5, 5, 'a', { placedOnTurn: 2 }),
    makeTile(5, 11, 'a', { placedOnTurn: 2 }),
  ];
  // Letter sum 7, word multiplier 2*2 = 4.
  assert.equal(score(placed, board), 28);
});

test('shared placed tile uses its DL premium in both words', () => {
  // Placed gor on row 8, cols 4-6; g at (8,4) is DL. Existing o,r,e below
  // form the cross-word gore. g counts as 2 in both words.
  // gor = 2+1+1 = 4; gore = 2+1+1+1 = 5; total 9.
  const board = [
    makeTile(9, 4, 'o', { placedOnTurn: 1 }),
    makeTile(10, 4, 'r', { placedOnTurn: 1 }),
    makeTile(11, 4, 'e', { placedOnTurn: 1 }),
  ];
  const placed = wordTiles('gor', 8, 4, { placedOnTurn: 2 });
  assert.equal(score(placed, board), 9);
});

test('bingo adds 50 for seven placed tiles', () => {
  // Seven a tiles on row 8, cols 1-7: (8,1) TW and (8,4) DL.
  // Letters: 1+1+1+(1*2)+1+1+1 = 8; TW x3 = 24; bingo +50 = 74.
  assert.equal(score(wordTiles('aaaaaaa', 8, 1)), 74);
});

test('blank on TL scores 0, with no error', () => {
  // Blank (assigned a) on TL (6,2), then o and r. Score 0+1+1 = 2.
  const placed = [
    makeTile(6, 2, 'a', { isBlank: true, placedOnTurn: 1 }),
    makeTile(6, 3, 'o', { placedOnTurn: 1 }),
    makeTile(6, 4, 'r', { placedOnTurn: 1 }),
  ];
  assert.equal(score(placed), 2);
});

test('an existing tile on a premium square does not trigger it again', () => {
  // Existing gore on row 9, cols 4-7; e at (9,7) is DL but it is not new.
  // Add s at (9,8) to make gores. Score 1+1+1+1+1 = 5 (not 6).
  const board = wordTiles('gore', 9, 4, { placedOnTurn: 1 });
  const placed = [makeTile(9, 8, 's', { placedOnTurn: 2 })];
  assert.equal(score(placed, board), 5);
});
