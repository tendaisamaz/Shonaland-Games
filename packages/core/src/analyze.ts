// Live placement analysis for the board hints (score bubble, red tiles, reasons).
// Unlike validatePlacement, this reads the whole placement and never throws for
// a bad line. It reports every word formed, the points, and a reason for each
// tile that must be marked red.

import { cellKey } from './board.ts';
import { computeScore } from './score.ts';
import type { LexiconLookup } from './validate.ts';
import { extractWords, type Axis, type WordCell } from './words.ts';
import type { PlacedTile, TileSet } from './tileset.ts';

export type TileIssueReason =
  | 'NOT_IN_LINE'
  | 'GAP'
  | 'OFF_CENTRE'
  | 'DISCONNECTED'
  | 'TOO_SHORT'
  | 'NOT_IN_LEXICON';

export interface TileIssue {
  reason: TileIssueReason;
  /** Short text shown near the red tiles. */
  message: string;
  /** Cell keys (`row,col`) to outline in red. */
  cells: string[];
  word?: string;
}

export interface AnalyzedWord {
  text: string;
  tokenKey: string;
  axis: Axis;
  valid: boolean;
  cells: WordCell[];
}

export interface PlacementAnalysis {
  /** True when every rule passes, including the word list. */
  valid: boolean;
  /** Total points for the move. Null when no word can be formed yet. */
  score: number | null;
  words: AnalyzedWord[];
  invalidWords: string[];
  issues: TileIssue[];
  /** Union of all issue cells. */
  invalidCells: string[];
  /** Main word (most newly placed tiles, then longest) for the meaning card. */
  badgeWord: string | null;
  badgeTokenKey: string | null;
}

function emptyAnalysis(): PlacementAnalysis {
  return {
    valid: true,
    score: null,
    words: [],
    invalidWords: [],
    issues: [],
    invalidCells: [],
    badgeWord: null,
    badgeTokenKey: null,
  };
}

export function analyzePlacement(
  placed: readonly PlacedTile[],
  board: readonly PlacedTile[],
  lexicon: LexiconLookup,
  tileSet: TileSet,
): PlacementAnalysis {
  if (placed.length === 0) return emptyAnalysis();

  const issues: TileIssue[] = [];
  const placedCells = placed.map((tile) => cellKey(tile.row, tile.col));

  const first = placed[0];
  const sameRow = placed.every((tile) => tile.row === first.row);
  const sameCol = placed.every((tile) => tile.col === first.col);
  if (!sameRow && !sameCol) {
    issues.push({ reason: 'NOT_IN_LINE', message: 'Tiles must be in one line', cells: placedCells });
    return { ...emptyAnalysis(), valid: false, issues, invalidCells: placedCells };
  }

  // Gap check: every cell between the first and last placed tile must be filled.
  const occupied = new Set(board.map((tile) => cellKey(tile.row, tile.col)));
  for (const key of placedCells) occupied.add(key);
  if (sameRow) {
    const cols = placed.map((tile) => tile.col);
    const min = Math.min(...cols);
    const max = Math.max(...cols);
    for (let col = min; col <= max; col += 1) {
      if (!occupied.has(cellKey(first.row, col))) {
        issues.push({ reason: 'GAP', message: 'Fill the gap', cells: placedCells });
        break;
      }
    }
  } else {
    const rows = placed.map((tile) => tile.row);
    const min = Math.min(...rows);
    const max = Math.max(...rows);
    for (let row = min; row <= max; row += 1) {
      if (!occupied.has(cellKey(row, first.col))) {
        issues.push({ reason: 'GAP', message: 'Fill the gap', cells: placedCells });
        break;
      }
    }
  }

  // Centre on the first move; connect to a tile on the board on later moves.
  if (board.length === 0) {
    if (!placed.some((tile) => tile.row === 8 && tile.col === 8)) {
      issues.push({ reason: 'OFF_CENTRE', message: 'Cover the centre star', cells: placedCells });
    }
  } else {
    const existing = new Set(board.map((tile) => cellKey(tile.row, tile.col)));
    const connected = placed.some((tile) =>
      [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => existing.has(cellKey(tile.row + dr, tile.col + dc))),
    );
    if (!connected) {
      issues.push({ reason: 'DISCONNECTED', message: 'Connect to a word', cells: placedCells });
    }
  }

  // Words formed by the placement, even when a word is not in the word list.
  let words: AnalyzedWord[] = [];
  try {
    words = extractWords(placed, board).map((word) => ({
      text: word.text,
      tokenKey: word.tokenKey,
      axis: word.axis,
      valid: lexicon.getByKey(word.tokenKey) != null,
      cells: word.cells,
    }));
  } catch {
    words = [];
  }

  if (words.length === 0) {
    issues.push({ reason: 'TOO_SHORT', message: 'Word is too short', cells: placedCells });
  } else {
    for (const word of words) {
      if (word.cells.length < 2) {
        issues.push({
          reason: 'TOO_SHORT',
          message: 'Word is too short',
          cells: word.cells.map((cell) => cellKey(cell.row, cell.col)),
          word: word.text,
        });
      }
    }
  }

  const invalidWords: string[] = [];
  for (const word of words) {
    if (word.valid) continue;
    invalidWords.push(word.text);
    // Mark the new tiles of the bad word. If the whole word is old tiles, mark the placed tiles instead.
    const newCells = word.cells.filter((cell) => cell.isNewlyPlaced).map((cell) => cellKey(cell.row, cell.col));
    issues.push({
      reason: 'NOT_IN_LEXICON',
      message: `${word.text} is not a word`,
      cells: newCells.length > 0 ? newCells : placedCells,
      word: word.text,
    });
  }

  let score: number | null = null;
  if (words.length > 0) {
    try {
      score = computeScore(words, placed, tileSet);
    } catch {
      score = null;
    }
  }

  const primary = [...words].sort((a, b) => {
    const aNew = a.cells.filter((cell) => cell.isNewlyPlaced).length;
    const bNew = b.cells.filter((cell) => cell.isNewlyPlaced).length;
    if (aNew !== bNew) return bNew - aNew;
    return b.cells.length - a.cells.length;
  })[0];

  const invalidCells = Array.from(new Set(issues.flatMap((issue) => issue.cells)));

  return {
    valid: issues.length === 0,
    score,
    words,
    invalidWords,
    issues,
    invalidCells,
    badgeWord: primary?.text ?? null,
    badgeTokenKey: primary?.tokenKey ?? null,
  };
}
