// Placement validation R1-R7 (spec §8).
// `board` holds the tiles already on the board before this move.
// `placed` holds the tiles placed this turn.

import { cellKey, inBounds } from './board.ts';
import { extractWords, type ExtractedWord } from './words.ts';
import type { PlacedTile } from './tileset.ts';

export type ReasonCode =
  | 'NO_TILES'
  | 'NOT_IN_LINE'
  | 'GAP'
  | 'OFF_CENTRE'
  | 'DISCONNECTED'
  | 'TOO_SHORT'
  | 'NOT_IN_LEXICON';

export interface LexiconLookup {
  getByKey(key: string): unknown;
}

export type ValidationResult =
  | { valid: true; words: ExtractedWord[] }
  | { valid: false; reason: ReasonCode; word?: string };

function invalid(reason: ReasonCode, word?: string): ValidationResult {
  return word === undefined ? { valid: false, reason } : { valid: false, reason, word };
}

export function validatePlacement(
  placed: readonly PlacedTile[],
  board: readonly PlacedTile[],
  lexicon: LexiconLookup,
): ValidationResult {
  // R1: at least one tile placed
  if (placed.length === 0) return invalid('NO_TILES');

  for (const p of placed) {
    if (!inBounds(p.row, p.col)) throw new RangeError(`Placed tile is outside the board: (${p.row}, ${p.col})`);
  }

  // R2: all placed tiles share one row or one column
  const first = placed[0];
  const sameRow = placed.every((p) => p.row === first.row);
  const sameCol = placed.every((p) => p.col === first.col);
  if (!sameRow && !sameCol) return invalid('NOT_IN_LINE');

  // Occupied cells: existing board plus this move. Reject overlap and duplicates.
  const occupied = new Set(board.map((t) => cellKey(t.row, t.col)));
  for (const p of placed) {
    const key = cellKey(p.row, p.col);
    if (occupied.has(key)) throw new Error(`Placed tile overlaps an occupied cell: (${p.row}, ${p.col})`);
    occupied.add(key);
  }

  // R3: no empty cell between the first and last placed tile in the line
  if (sameRow) {
    const cols = placed.map((p) => p.col);
    const min = Math.min(...cols);
    const max = Math.max(...cols);
    for (let col = min; col <= max; col++) {
      if (!occupied.has(cellKey(first.row, col))) return invalid('GAP');
    }
  } else {
    const rows = placed.map((p) => p.row);
    const min = Math.min(...rows);
    const max = Math.max(...rows);
    for (let row = min; row <= max; row++) {
      if (!occupied.has(cellKey(row, first.col))) return invalid('GAP');
    }
  }

  // R4: first move covers the centre; later moves touch an existing tile orthogonally
  if (board.length === 0) {
    if (!placed.some((p) => p.row === 8 && p.col === 8)) return invalid('OFF_CENTRE');
  } else {
    const existing = new Set(board.map((t) => cellKey(t.row, t.col)));
    const connected = placed.some((p) =>
      [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => existing.has(cellKey(p.row + dr, p.col + dc))),
    );
    if (!connected) return invalid('DISCONNECTED');
  }

  // R5: extract words. R6: each word has at least 2 tokens.
  const words = extractWords(placed, board);
  if (words.length === 0 || words.some((word) => word.cells.length < 2)) return invalid('TOO_SHORT');

  // R7: every extracted word exists in the lexicon (token_key lookup)
  for (const word of words) {
    if (lexicon.getByKey(word.tokenKey) == null) return invalid('NOT_IN_LEXICON', word.text);
  }

  return { valid: true, words };
}
