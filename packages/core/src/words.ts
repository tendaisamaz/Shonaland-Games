// Word extraction (spec §9). `board` is the board before the move and
// `placed` are the tiles placed this turn. Both lists include row and col.

import { tokenKey } from './alphabet.ts';
import { cellKey } from './board.ts';
import type { PlacedTile } from './tileset.ts';

export type Axis = 'H' | 'V';

export interface WordCell {
  row: number;
  col: number;
  token: string;
  isBlank: boolean;
  isNewlyPlaced: boolean;
}

export interface ExtractedWord {
  cells: WordCell[];
  /** Tokens concatenated, for example `chikoro`. */
  text: string;
  /** Lookup key for the lexicon (tokens joined by U+001F). */
  tokenKey: string;
  axis: Axis;
}

/**
 * Extract the main word and all cross-words formed by a placement.
 * A single placed tile can form a word on both axes (spec §9).
 */
export function extractWords(placed: readonly PlacedTile[], board: readonly PlacedTile[]): ExtractedWord[] {
  if (placed.length === 0) return [];

  const placedKeys = new Set(placed.map((t) => cellKey(t.row, t.col)));
  const cells = new Map<string, PlacedTile>();
  for (const t of board) cells.set(cellKey(t.row, t.col), t);
  for (const t of placed) cells.set(cellKey(t.row, t.col), t);

  const words: ExtractedWord[] = [];
  const seen = new Set<string>();

  function addRun(row: number, col: number, axis: Axis): void {
    const dr = axis === 'V' ? 1 : 0;
    const dc = axis === 'H' ? 1 : 0;

    let startRow = row;
    let startCol = col;
    while (cells.has(cellKey(startRow - dr, startCol - dc))) {
      startRow -= dr;
      startCol -= dc;
    }

    const run: PlacedTile[] = [];
    let r = startRow;
    let c = startCol;
    while (cells.has(cellKey(r, c))) {
      run.push(cells.get(cellKey(r, c))!);
      r += dr;
      c += dc;
    }
    if (run.length < 2) return;

    const startKey = cellKey(startRow, startCol);
    const dedupeKey = `${startKey}:${axis}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const wordCells: WordCell[] = run.map((tile, i) => {
      const cellRow = startRow + i * dr;
      const cellCol = startCol + i * dc;
      return {
        row: cellRow,
        col: cellCol,
        token: tile.token,
        isBlank: tile.isBlank,
        isNewlyPlaced: placedKeys.has(cellKey(cellRow, cellCol)),
      };
    });
    const tokens = wordCells.map((cell) => cell.token);
    words.push({
      cells: wordCells,
      text: tokens.join(''),
      tokenKey: tokenKey(tokens),
      axis,
    });
  }

  if (placed.length === 1) {
    const p = placed[0];
    addRun(p.row, p.col, 'H');
    addRun(p.row, p.col, 'V');
    return words;
  }

  const first = placed[0];
  const sameRow = placed.every((p) => p.row === first.row);
  const sameCol = placed.every((p) => p.col === first.col);
  if (!sameRow && !sameCol) throw new Error('Placed tiles are not in one line');

  const mainAxis: Axis = sameRow ? 'H' : 'V';
  const crossAxis: Axis = mainAxis === 'H' ? 'V' : 'H';
  addRun(first.row, first.col, mainAxis);
  for (const p of placed) addRun(p.row, p.col, crossAxis);
  return words;
}
