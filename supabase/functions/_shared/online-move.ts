// Shared server-side move logic for online play (Phase 2).
//
// Used by the submit-move Edge Function and by the Node tests. It takes a snapshot of the game,
// validates and scores the move with the same pure rules the app uses (packages/core and
// packages/engine), then hands the outcome to the service-role-only commit_move database function.
//
// The server owns the bag and every rack. This module never trusts a client for turn, score or tiles:
// the move request only names tiles from the caller's own rack and the cells to put them on.

import type { PlacedTile, Tile, TileSet } from '../../../packages/core/src/tileset.ts';
import { extractWords } from '../../../packages/core/src/words.ts';
import type { LexiconLookup } from '../../../packages/core/src/validate.ts';
import { applyAction } from '../../../packages/engine/src/turn.ts';
import type { GameState, Move } from '../../../packages/engine/src/state.ts';
import tilesetJson from '../../../apps/mobile/src/data/tileset.json' with { type: 'json' };

export const SERVER_TILESET = tilesetJson as unknown as TileSet;

export interface OnlineGameRow {
  id: string;
  status: string;
  turn_number: number;
  current_seat: number | null;
  board: PlacedTile[];
  lexicon_version: string;
  tileset_version: string;
  rng_state: number | string;
  scoreless_turns: number;
  endgame: unknown | null;
}

export interface OnlinePlayerRow {
  seat: number;
  user_id: string | null;
  display_name: string;
  score: number;
  forfeited_at?: string | null;
}

export interface OnlineRackRow {
  user_id: string;
  tiles: Tile[];
}

export interface OnlineContextRows {
  game: OnlineGameRow;
  players: OnlinePlayerRow[];
  racks: OnlineRackRow[];
  bag: { tiles: Tile[]; seed: string };
}

export interface MovePlacementInput {
  row: number;
  col: number;
  tile_id: string;
  blank_token?: string;
}

export interface MoveRequestInput {
  type: string;
  placements?: MovePlacementInput[];
  tile_ids?: string[];
}

export interface SubmitMoveInput {
  user_id: string;
  game_id: string;
  move_id: string;
  expected_turn: number;
  move: MoveRequestInput;
}

export interface CommitMovePayload {
  game_id: string;
  user_id: string;
  move_id: string;
  expected_turn: number;
  move: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface CommitMoveResponse {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

export interface ExistingMove {
  user_id: string | null;
  type: string;
}

export interface MoveIO {
  loadContext(gameId: string): Promise<OnlineContextRows | null>;
  /** Finds a saved move by its id, so a retry returns the saved success instead of a turn conflict. */
  lookupMove(gameId: string, moveId: string): Promise<ExistingMove | null>;
  loadLexicon(version: string, keys: string[]): Promise<Set<string>>;
  commit(payload: CommitMovePayload): Promise<CommitMoveResponse>;
}

export type SubmitMoveResult = CommitMoveResponse & { word?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, word?: string): SubmitMoveResult {
  return word === undefined ? { ok: false, error } : { ok: false, error, word };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseIntInRange(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) return null;
  return value;
}

function parsePlacements(raw: unknown): MovePlacementInput[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 7) return null;
  const out: MovePlacementInput[] = [];
  for (const item of raw) {
    if (!isObject(item)) return null;
    const row = parseIntInRange(item.row, -100, 100);
    const col = parseIntInRange(item.col, -100, 100);
    if (row === null || col === null) return null;
    if (typeof item.tile_id !== 'string' || item.tile_id.length < 1 || item.tile_id.length > 32) return null;
    if (item.blank_token !== undefined && (typeof item.blank_token !== 'string' || item.blank_token.length > 8)) return null;
    out.push({
      row,
      col,
      tile_id: item.tile_id,
      ...(typeof item.blank_token === 'string' ? { blank_token: item.blank_token } : {}),
    });
  }
  return out;
}

function parseExchangeTileIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 7) return null;
  const ids: string[] = [];
  for (const id of raw) {
    if (typeof id !== 'string' || id.length < 1 || id.length > 32) return null;
    ids.push(id);
  }
  return ids;
}

/** Keys of every word this placement could form, so the server reads only those word-list rows. */
function candidateWordKeys(state: GameState, rack: Tile[], placements: MovePlacementInput[]): string[] {
  const placed: PlacedTile[] = [];
  for (const placement of placements) {
    const tile = rack.find((item) => item.id === placement.tile_id);
    if (!tile) continue;
    const token = tile.isBlank ? (placement.blank_token ?? '') : (tile.token ?? '');
    if (!token) continue;
    placed.push({
      row: placement.row,
      col: placement.col,
      token,
      isBlank: tile.isBlank,
      tileId: tile.id,
      placedOnTurn: state.turnNumber,
    });
  }
  if (placed.length === 0) return [];
  try {
    const words = extractWords(placed, state.board);
    return [...new Set(words.map((word) => word.tokenKey))];
  } catch {
    // Not one line: let the engine report NOT_IN_LINE before any word-list check.
    return [];
  }
}

function buildMovePayload(move: Move, usedTileIds: string[]): Record<string, unknown> {
  if (move.type === 'PLAY') {
    return {
      type: 'play',
      placements: move.placed,
      words: move.words,
      score: move.score,
      tile_ids: usedTileIds,
    };
  }
  if (move.type === 'EXCHANGE') {
    // The ids are passed only so commit_move can recheck rack ownership; they are never written to moves.
    return {
      type: 'exchange',
      exchange_count: move.count,
      score: 0,
      used_tile_ids: usedTileIds,
    };
  }
  return { type: 'pass', score: 0 };
}

/**
 * Validates a move request, simulations the turn with the shared engine, and commits it through IO.
 * All expected failures come back as { ok: false, error }.
 */
export async function submitOnlineMove(io: MoveIO, input: SubmitMoveInput): Promise<SubmitMoveResult> {
  if (!input || typeof input !== 'object') return fail('INVALID_REQUEST');
  if (typeof input.user_id !== 'string' || !UUID_PATTERN.test(input.user_id)) return fail('NOT_SIGNED_IN');
  if (typeof input.game_id !== 'string' || !UUID_PATTERN.test(input.game_id)) return fail('INVALID_REQUEST');
  if (typeof input.move_id !== 'string' || !UUID_PATTERN.test(input.move_id)) return fail('INVALID_REQUEST');
  if (typeof input.expected_turn !== 'number' || !Number.isInteger(input.expected_turn) || input.expected_turn < 1) {
    return fail('INVALID_REQUEST');
  }
  if (!isObject(input.move) || typeof input.move.type !== 'string') return fail('INVALID_REQUEST');
  const moveType = input.move.type;
  if (moveType !== 'play' && moveType !== 'exchange' && moveType !== 'pass') return fail('INVALID_MOVE');

  let placements: MovePlacementInput[] | null = null;
  let exchangeIds: string[] | null = null;
  if (moveType === 'play') {
    placements = parsePlacements(input.move.placements);
    if (placements === null) return fail('INVALID_MOVE');
  } else if (moveType === 'exchange') {
    exchangeIds = parseExchangeTileIds(input.move.tile_ids);
    if (exchangeIds === null) return fail('INVALID_MOVE');
  }

  const rows = await io.loadContext(input.game_id);
  if (!rows) return fail('GAME_NOT_FOUND');

  const players = [...rows.players].sort((a, b) => a.seat - b.seat);
  const callerIndex = players.findIndex((player) => player.user_id === input.user_id);
  if (callerIndex < 0) return fail('NOT_A_PLAYER');

  // A retry of a saved move is a success, even after the game has moved on or ended.
  const existingMove = await io.lookupMove(input.game_id, input.move_id);
  if (existingMove) {
    if (existingMove.user_id !== input.user_id) return fail('MOVE_ID_CONFLICT');
    return io.commit({
      game_id: input.game_id,
      user_id: input.user_id,
      move_id: input.move_id,
      expected_turn: input.expected_turn,
      move: { type: existingMove.type },
      result: {},
    });
  }

  if (rows.game.status !== 'active') return fail('GAME_NOT_ACTIVE');
  if (players[callerIndex].forfeited_at) return fail('FORFEITED');
  if (rows.game.tileset_version !== SERVER_TILESET.version) return fail('TILESET_UNSUPPORTED');
  if (rows.game.turn_number !== input.expected_turn) return fail('TURN_CONFLICT');
  if (rows.game.current_seat !== players[callerIndex].seat) return fail('NOT_YOUR_TURN');

  // Forfeited seats sit out. The shared engine only sees the active players.
  const activePlayers = players.filter((player) => !player.forfeited_at && player.user_id !== null);
  const callerActiveIndex = activePlayers.findIndex((player) => player.user_id === input.user_id);
  if (callerActiveIndex < 0) return fail('FORFEITED');
  if (activePlayers.length < 2) return fail('GAME_NOT_ACTIVE');
  const currentPlayerIndex = activePlayers.findIndex((player) => player.seat === rows.game.current_seat);
  if (currentPlayerIndex < 0) return fail('GAME_DATA_INVALID');

  const rackByUser = new Map<string, Tile[]>();
  for (const rack of rows.racks) rackByUser.set(rack.user_id, rack.tiles ?? []);
  const racks: Tile[][] = [];
  for (const player of activePlayers) {
    const rack = rackByUser.get(player.user_id as string);
    if (!rack) return fail('GAME_DATA_INVALID');
    racks.push(rack);
  }
  if (!rows.bag || !Array.isArray(rows.bag.tiles)) return fail('GAME_DATA_INVALID');

  const state: GameState = {
    gameId: rows.game.id,
    seed: 0,
    rngState: Number(rows.game.rng_state) >>> 0,
    players: activePlayers.map((player, index) => ({
      id: player.user_id as string,
      name: player.display_name,
      rack: racks[index].map((tile) => ({ ...tile })),
      score: player.score,
      isBot: false,
    })),
    board: (rows.game.board ?? []).map((tile) => ({ ...tile })),
    pending: [],
    bag: rows.bag.tiles.map((tile) => ({ ...tile })),
    currentPlayerIndex,
    turnNumber: rows.game.turn_number,
    consecutiveScorelessTurns: rows.game.scoreless_turns ?? 0,
    status: 'IN_PROGRESS',
    lexiconVersion: rows.game.lexicon_version,
    tileSetVersion: rows.game.tileset_version,
    moveLog: [],
    endgame: null,
  };

  const callerRack = state.players[callerActiveIndex].rack;
  let lexiconKeys: string[] = [];
  if (moveType === 'play' && placements) {
    lexiconKeys = candidateWordKeys(state, callerRack, placements);
  }
  const knownKeys = lexiconKeys.length > 0 ? await io.loadLexicon(rows.game.lexicon_version, lexiconKeys) : new Set<string>();
  const lexicon: LexiconLookup = {
    getByKey(key: string) {
      return knownKeys.has(key) ? { key } : undefined;
    },
  };
  const context = { lexicon, tileSet: SERVER_TILESET };

  let move: Move;
  let nextState: GameState;
  let usedTileIds: string[] = [];

  if (moveType === 'play' && placements) {
    let current = state;
    for (const placement of placements) {
      const result = applyAction(
        current,
        {
          type: 'PLACE_TILE',
          tileId: placement.tile_id,
          row: placement.row,
          col: placement.col,
          blankToken: placement.blank_token,
        },
        context,
      );
      if (!result.ok) return fail(result.error ?? 'INVALID_MOVE', result.word);
      current = result.state;
    }
    const submitted = applyAction(current, { type: 'SUBMIT' }, context);
    if (!submitted.ok) return fail(submitted.error ?? 'INVALID_MOVE', submitted.word);
    if (!submitted.move || submitted.move.type !== 'PLAY') return fail('SERVER_ERROR');
    move = submitted.move;
    nextState = submitted.state;
    usedTileIds = move.placed.map((tile) => tile.tileId);
  } else if (moveType === 'exchange' && exchangeIds) {
    const result = applyAction(state, { type: 'EXCHANGE', tileIds: exchangeIds }, context);
    if (!result.ok) return fail(result.error ?? 'INVALID_MOVE');
    if (!result.move || result.move.type !== 'EXCHANGE') return fail('SERVER_ERROR');
    move = result.move;
    nextState = result.state;
    usedTileIds = exchangeIds;
  } else {
    const result = applyAction(state, { type: 'PASS' }, context);
    if (!result.ok) return fail(result.error ?? 'INVALID_MOVE');
    if (!result.move || result.move.type !== 'PASS') return fail('SERVER_ERROR');
    move = result.move;
    nextState = result.state;
  }

  const nextSeat = activePlayers[nextState.currentPlayerIndex]?.seat;
  if (nextSeat === undefined) return fail('SERVER_ERROR');
  const callerNext = nextState.players[callerActiveIndex];

  // Forfeited seats keep their score and still appear in the final breakdown.
  if (nextState.status === 'FINISHED' && nextState.endgame) {
    const sittingOut = players.filter((player) => player.forfeited_at || player.user_id === null);
    if (sittingOut.length > 0) {
      nextState.endgame = {
        ...nextState.endgame,
        breakdown: [
          ...nextState.endgame.breakdown,
          ...sittingOut.map((player) => ({
            playerId: player.user_id ?? `deleted-seat-${player.seat}`,
            name: player.display_name,
            gameScore: player.score,
            rackValue: 0,
            rackBonus: 0,
            finalScore: player.score,
          })),
        ],
      };
    }
  }

  const scores = players.map((player) => {
    const activeIndex = activePlayers.findIndex((item) => item.seat === player.seat);
    return {
      seat: player.seat,
      score: activeIndex >= 0 ? nextState.players[activeIndex].score : player.score,
    };
  });

  const movePayload = buildMovePayload(move, usedTileIds);
  const resultPayload = {
    board: nextState.board,
    next_turn: nextState.turnNumber,
    next_seat: nextSeat,
    scoreless_turns: nextState.consecutiveScorelessTurns,
    rng_state: nextState.rngState,
    status: nextState.status === 'FINISHED' ? 'finished' : 'active',
    finished_reason: nextState.status === 'FINISHED' ? 'completed' : null,
    endgame: nextState.endgame,
    scores,
    my_rack: callerNext.rack,
    bag: nextState.bag,
  };

  return io.commit({
    game_id: input.game_id,
    user_id: input.user_id,
    move_id: input.move_id,
    expected_turn: input.expected_turn,
    move: movePayload,
    result: resultPayload,
  });
}

/** True when a value looks like a UUID. Used by the HTTP wrapper. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}
