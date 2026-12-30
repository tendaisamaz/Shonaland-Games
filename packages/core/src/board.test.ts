import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SIZE,
  DOUBLE_LETTER_SQUARES,
  DOUBLE_WORD_SQUARES,
  TRIPLE_LETTER_SQUARES,
  TRIPLE_WORD_SQUARES,
  inBounds,
  premiumAt,
  type Premium,
} from './board.ts';

test('premium squares have the spec counts and 61 in total', () => {
  assert.equal(TRIPLE_WORD_SQUARES.length, 8);
  assert.equal(DOUBLE_WORD_SQUARES.length, 17);
  assert.equal(TRIPLE_LETTER_SQUARES.length, 12);
  assert.equal(DOUBLE_LETTER_SQUARES.length, 24);

  const counts: Record<Premium, number> = { NONE: 0, DL: 0, TL: 0, DW: 0, TW: 0 };
  for (let row = 1; row <= BOARD_SIZE; row++) {
    for (let col = 1; col <= BOARD_SIZE; col++) {
      counts[premiumAt(row, col)]++;
    }
  }
  assert.deepEqual(counts, { NONE: 164, DL: 24, TL: 12, DW: 17, TW: 8 });
  assert.equal(counts.DL + counts.TL + counts.DW + counts.TW, 61);
});

test('premium map is symmetric under reflections and transposition', () => {
  for (let row = 1; row <= BOARD_SIZE; row++) {
    for (let col = 1; col <= BOARD_SIZE; col++) {
      const p = premiumAt(row, col);
      assert.equal(premiumAt(row, BOARD_SIZE + 1 - col), p, `horizontal reflection (${row},${col})`);
      assert.equal(premiumAt(BOARD_SIZE + 1 - row, col), p, `vertical reflection (${row},${col})`);
      assert.equal(premiumAt(col, row), p, `transpose (${row},${col})`);
    }
  }
});

test('centre is DW and the corners are TW', () => {
  assert.equal(premiumAt(8, 8), 'DW');
  for (const [row, col] of [[1, 1], [1, 15], [15, 1], [15, 15]]) {
    assert.equal(premiumAt(row, col), 'TW');
  }
});

test('inBounds accepts 1..15 only', () => {
  assert.equal(inBounds(1, 1), true);
  assert.equal(inBounds(15, 15), true);
  assert.equal(inBounds(0, 1), false);
  assert.equal(inBounds(16, 15), false);
  assert.equal(inBounds(8, 16), false);
  assert.equal(inBounds(1.5, 1), false);
});
