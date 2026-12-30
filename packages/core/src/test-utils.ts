// Helpers used by the core tests only.

import { CANDIDATE_ALPHABET } from './alphabet.ts';
import { tokenise } from './tokenise.ts';
import { LexiconIndex } from './lexicon.ts';
import type { PlacedTile, TileSet } from './tileset.ts';

let idCounter = 0;

export function makeTile(
  row: number,
  col: number,
  token: string,
  overrides: Partial<PlacedTile> = {},
): PlacedTile {
  return {
    row,
    col,
    token,
    isBlank: overrides.isBlank ?? false,
    tileId: overrides.tileId ?? `tile-${++idCounter}`,
    placedOnTurn: overrides.placedOnTurn ?? 1,
  };
}

export function wordTiles(
  word: string,
  row: number,
  startCol: number,
  overrides: Partial<PlacedTile> = {},
): PlacedTile[] {
  const tokens = tokenise(word);
  if (tokens === null) throw new Error(`Cannot tokenise test word: ${word}`);
  return tokens.map((token, i) => makeTile(row, startCol + i, token, overrides));
}

export const TEST_POINTS: Readonly<Record<string, number>> = {
  ...Object.fromEntries([...CANDIDATE_ALPHABET].map((unit) => [unit, 1])),
  ch: 3,
};

export const TEST_TILESET: TileSet = {
  version: '1.0.0-test',
  points: TEST_POINTS,
  counts: {},
  blankCount: 2,
};

export function makeLexicon(words: readonly string[]): LexiconIndex {
  return new LexiconIndex(
    words.map((display) => ({ display, definitionEnglish: 'test', partOfSpeech: 'noun' })),
  );
}
