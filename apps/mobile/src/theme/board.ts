export const BOARD_SIZE = 15;

export type Premium = 'NONE' | 'DL' | 'TL' | 'DW' | 'TW' | 'CENTER';

// Same layout as packages/core/src/board.ts (spec §4). Kept local for the app shell.
const TRIPLE_WORD: ReadonlyArray<readonly [number, number]> = [
  [1, 1], [1, 8], [1, 15], [8, 1], [8, 15], [15, 1], [15, 8], [15, 15],
];
const DOUBLE_WORD: ReadonlyArray<readonly [number, number]> = [
  [2, 2], [2, 14], [3, 3], [3, 13], [4, 4], [4, 12], [5, 5], [5, 11],
  [8, 8], [11, 5], [11, 11], [12, 4], [12, 12], [13, 3], [13, 13],
  [14, 2], [14, 14],
];
const TRIPLE_LETTER: ReadonlyArray<readonly [number, number]> = [
  [2, 6], [2, 10], [6, 2], [6, 6], [6, 10], [6, 14],
  [10, 2], [10, 6], [10, 10], [10, 14], [14, 6], [14, 10],
];
const DOUBLE_LETTER: ReadonlyArray<readonly [number, number]> = [
  [1, 4], [1, 12], [3, 7], [3, 9], [4, 1], [4, 8], [4, 15],
  [7, 3], [7, 7], [7, 9], [7, 13], [8, 4], [8, 12],
  [9, 3], [9, 7], [9, 9], [9, 13], [12, 1], [12, 8], [12, 15],
  [13, 7], [13, 9], [15, 4], [15, 12],
];

const PREMIUMS = new Map<string, Premium>();

function add(squares: ReadonlyArray<readonly [number, number]>, type: Premium): void {
  for (const [row, col] of squares) PREMIUMS.set(`${row},${col}`, type);
}

add(TRIPLE_WORD, 'TW');
add(DOUBLE_WORD, 'DW');
add(TRIPLE_LETTER, 'TL');
add(DOUBLE_LETTER, 'DL');

export function premiumAt(row: number, col: number): Premium {
  if (row === 8 && col === 8) return 'CENTER';
  return PREMIUMS.get(`${row},${col}`) ?? 'NONE';
}

export const COLUMN_LABELS = 'ABCDEFGHIJKLMNO'.split('');
export const ROW_LABELS = Array.from({ length: BOARD_SIZE }, (_, index) => String(index + 1));
