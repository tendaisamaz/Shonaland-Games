// Game state, player, move and action types (spec §7).

import type { PlacedTile, Tile, TileSet } from '../../core/src/tileset.ts';
import type { ValidationResult } from '../../core/src/validate.ts';
import { createBag, RACK_SIZE } from './bag.ts';
import type { EndgameResult } from './endgame.ts';
import type { BoostType, BoostUse, SpyReveal } from './boosts.ts';

export type GameStatus = 'IN_PROGRESS' | 'FINISHED';

export interface Player {
  id: string;
  name: string;
  rack: Tile[];
  score: number;
  isBot: boolean;
}

export type Move =
  | {
      type: 'PLAY';
      playerId: string;
      turnNumber: number;
      placed: PlacedTile[];
      words: Array<{ text: string; axis: 'H' | 'V' }>;
      score: number;
      bingo: boolean;
    }
  | {
      type: 'EXCHANGE';
      playerId: string;
      turnNumber: number;
      tileIds: string[];
      count: number;
    }
  | {
      type: 'PASS';
      playerId: string;
      turnNumber: number;
    }
  | {
      type: 'BOOST';
      playerId: string;
      turnNumber: number;
      boost: BoostType;
      tileIds?: string[];
    };

export interface GameState {
  gameId: string;
  seed: number;
  rngState: number;
  players: Player[];
  /** Tiles committed to the board. */
  board: PlacedTile[];
  /** Tiles placed this turn but not yet submitted. */
  pending: PlacedTile[];
  bag: Tile[];
  currentPlayerIndex: number;
  turnNumber: number;
  consecutiveScorelessTurns: number;
  status: GameStatus;
  lexiconVersion: string;
  tileSetVersion: string;
  moveLog: Move[];
  endgame: EndgameResult | null;
  /** Boost uses in this game. Optional so older saved games still load. */
  boostsUsed?: BoostUse[];
  /** Tiles revealed by Word Spy for the current turn only. */
  spyReveal?: SpyReveal | null;
  /** Show word validity while placing tiles. Set when the game is made and never changed. Old saves read as true. */
  showValidity?: boolean;
  /** Boosts are on for this game. Used by online games; local games keep the choice in the saved file. */
  showBoosts?: boolean;
}

export type GameAction =
  | { type: 'PLACE_TILE'; tileId: string; row: number; col: number; blankToken?: string }
  | { type: 'RECALL_TILES' }
  | { type: 'SUBMIT' }
  | { type: 'EXCHANGE'; tileIds: string[] }
  | { type: 'PASS' }
  | { type: 'SHUFFLE_RACK' }
  | { type: 'USE_BOOST'; boost: BoostType; tileId?: string };

export interface ActionResult {
  ok: boolean;
  state: GameState;
  /** Engine error code or core placement reason code. */
  error?: string;
  /** Word that failed the lexicon check, when applicable. */
  word?: string;
  move?: Move;
  validation?: ValidationResult;
}

export interface PlayerSetup {
  id: string;
  name: string;
  isBot?: boolean;
}

export interface CreateGameOptions {
  gameId: string;
  seed: number;
  players: readonly PlayerSetup[];
  lexiconVersion: string;
  tileSetVersion?: string;
  firstPlayerIndex?: number;
  /** Show word validity while placing tiles. Default on. */
  showValidity?: boolean;
}

export function cloneGameState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function totalTilesInPlay(state: GameState): number {
  const rackTiles = state.players.reduce((sum, player) => sum + player.rack.length, 0);
  return state.board.length + state.pending.length + rackTiles + state.bag.length;
}

export function createGame(opts: CreateGameOptions, tileSet: TileSet): GameState {
  if (!opts.gameId) throw new Error('gameId is required');
  if (!Number.isInteger(opts.seed) || opts.seed < 0 || opts.seed > 0xffffffff) {
    throw new Error('seed must be an unsigned 32-bit integer');
  }
  if (opts.players.length < 2 || opts.players.length > 4) {
    throw new Error('A game needs 2 to 4 players');
  }
  const ids = new Set<string>();
  for (const player of opts.players) {
    if (!player.id || !player.name) throw new Error('Each player needs an id and a name');
    if (ids.has(player.id)) throw new Error(`Duplicate player id: ${player.id}`);
    ids.add(player.id);
  }
  const firstPlayerIndex = opts.firstPlayerIndex ?? 0;
  if (!Number.isInteger(firstPlayerIndex) || firstPlayerIndex < 0 || firstPlayerIndex >= opts.players.length) {
    throw new Error('firstPlayerIndex is out of range');
  }

  const seed = opts.seed >>> 0;
  const initial = createBag(tileSet, seed);
  const bag = [...initial.bag];
  const players: Player[] = opts.players.map((setup) => {
    const rack: Tile[] = [];
    for (let i = 0; i < RACK_SIZE && bag.length > 0; i++) {
      rack.push(bag.pop()!);
    }
    return {
      id: setup.id,
      name: setup.name,
      rack,
      score: 0,
      isBot: setup.isBot ?? false,
    };
  });

  return {
    gameId: opts.gameId,
    seed,
    rngState: initial.rngState,
    players,
    board: [],
    pending: [],
    bag,
    currentPlayerIndex: firstPlayerIndex,
    turnNumber: 1,
    consecutiveScorelessTurns: 0,
    status: 'IN_PROGRESS',
    lexiconVersion: opts.lexiconVersion,
    tileSetVersion: opts.tileSetVersion ?? tileSet.version,
    moveLog: [],
    endgame: null,
    boostsUsed: [],
    spyReveal: null,
    showValidity: opts.showValidity ?? true,
  };
}

export interface ResumeCompatibility {
  /** False when the tile set changed: WF-13 allows Discard only. */
  canResume: boolean;
  wordListChanged: boolean;
  tileSetChanged: boolean;
  /** Messages for screen S-31. */
  warnings: string[];
}

/** Check a saved game against the current lexicon and tile set (WF-13, S-31). */
export function checkResumeCompatibility(
  state: GameState,
  current: { lexiconVersion: string; tileSetVersion: string },
): ResumeCompatibility {
  const wordListChanged = state.lexiconVersion !== current.lexiconVersion;
  const tileSetChanged = state.tileSetVersion !== current.tileSetVersion;
  const warnings: string[] = [];
  if (wordListChanged) {
    warnings.push(`Saved game uses lexicon ${state.lexiconVersion}; current is ${current.lexiconVersion}`);
  }
  if (tileSetChanged) {
    warnings.push(`Saved game uses tile set ${state.tileSetVersion}; current is ${current.tileSetVersion}`);
  }
  return { canResume: !tileSetChanged, wordListChanged, tileSetChanged, warnings };
}
