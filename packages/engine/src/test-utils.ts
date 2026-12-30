// Shared test fixtures for the engine tests. Uses a tiny 4-unit tile set with
// every 2-unit combination in the lexicon so a first move is always available.

import { LexiconIndex } from '../../core/src/lexicon.ts';
import type { Tile, TileSet } from '../../core/src/tileset.ts';
import { createGame, type GameAction, type GameState, type PlayerSetup } from './state.ts';
import type { EngineContext } from './turn.ts';

export const TEST_UNITS = ['g', 'o', 'r', 'e'] as const;

export const TEST_TILESET: TileSet = {
  version: '1.0.0-test',
  points: { g: 1, o: 1, r: 1, e: 1 },
  counts: { g: 25, o: 25, r: 24, e: 24 },
  blankCount: 2,
};

export const SMALL_TILESET: TileSet = {
  version: '1.0.0-small',
  points: { g: 1, o: 1 },
  counts: { g: 8, o: 8 },
  blankCount: 2,
};

const words: string[] = [];
for (const a of TEST_UNITS) {
  for (const b of TEST_UNITS) words.push(`${a}${b}`);
}
words.push('gore', 'ogre');
export const TEST_LEXICON = new LexiconIndex(words.map((display) => ({ display })));

export function makeContext(lexicon: LexiconIndex = TEST_LEXICON, tileSet: TileSet = TEST_TILESET): EngineContext {
  return { lexicon, tileSet };
}

export function makeGame(
  opts: {
    gameId?: string;
    seed?: number;
    players?: PlayerSetup[];
    tileSet?: TileSet;
    lexiconVersion?: string;
    firstPlayerIndex?: number;
  } = {},
): GameState {
  return createGame(
    {
      gameId: opts.gameId ?? 'test-game',
      seed: opts.seed ?? 12345,
      players: opts.players ?? [
        { id: 'p1', name: 'Player 1' },
        { id: 'p2', name: 'Player 2' },
      ],
      lexiconVersion: opts.lexiconVersion ?? '0.1.0-test',
      firstPlayerIndex: opts.firstPlayerIndex,
    },
    opts.tileSet ?? TEST_TILESET,
  );
}

/** First two non-blank rack tiles of the current player, placed across the centre. */
export function firstMoveActions(state: GameState, lexicon: LexiconIndex = TEST_LEXICON): GameAction[] | null {
  const player = state.players[state.currentPlayerIndex];
  const tiles = player.rack.filter((tile) => !tile.isBlank);
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const word = `${tiles[i].token}${tiles[j].token}`;
      if (lexicon.has(word)) {
        return [
          { type: 'PLACE_TILE', tileId: tiles[i].id, row: 8, col: 8 },
          { type: 'PLACE_TILE', tileId: tiles[j].id, row: 8, col: 9 },
        ];
      }
    }
  }
  return null;
}

export function rackTile(token: string, id?: string): Tile {
  return { id: id ?? `tile-${token}`, token, isBlank: false };
}

export function findGameWithBlankInFirstRack(maxSeed = 1000): GameState | null {
  for (let seed = 1; seed <= maxSeed; seed++) {
    const candidate = makeGame({ seed });
    if (candidate.players[0].rack.some((tile) => tile.isBlank)) return candidate;
  }
  return null;
}
