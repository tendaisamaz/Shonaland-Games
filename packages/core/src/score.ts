// Scoring (spec §10).

import { premiumAt } from './board.ts';
import type { ExtractedWord } from './words.ts';
import type { PlacedTile, TileSet } from './tileset.ts';

export function computeScore(
  words: readonly ExtractedWord[],
  placed: readonly PlacedTile[],
  tileSet: TileSet,
): number {
  let total = 0;

  for (const word of words) {
    let wordScore = 0;
    let wordMultiplier = 1;

    for (const cell of word.cells) {
      let value = 0;
      if (!cell.isBlank) {
        const points = tileSet.points[cell.token];
        if (points === undefined) throw new Error(`No point value for unit: ${cell.token}`);
        value = points;
      }
      if (cell.isNewlyPlaced) {
        switch (premiumAt(cell.row, cell.col)) {
          case 'DL':
            value *= 2;
            break;
          case 'TL':
            value *= 3;
            break;
          case 'DW':
            wordMultiplier *= 2;
            break;
          case 'TW':
            wordMultiplier *= 3;
            break;
        }
      }
      wordScore += value;
    }

    total += wordScore * wordMultiplier;
  }

  if (placed.length === 7) total += 50;
  return total;
}
