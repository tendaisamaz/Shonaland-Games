// SQLite persistence for local games (spec §15). Uses the built-in node:sqlite driver
// for headless use and tests. A mobile adapter can wrap the same schema functions.

import { DatabaseSync } from 'node:sqlite';
import type { PlacedTile, Tile } from '../../core/src/tileset.ts';
import { applyAction, type EngineContext } from './turn.ts';
import type { ActionResult, GameAction, GameState, Move, Player } from './state.ts';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS lexicon_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS games (
  game_id TEXT PRIMARY KEY,
  seed INTEGER NOT NULL,
  rng_state INTEGER NOT NULL,
  status TEXT NOT NULL,
  current_player_index INTEGER NOT NULL,
  turn_number INTEGER NOT NULL,
  consecutive_scoreless_turns INTEGER NOT NULL,
  lexicon_version TEXT NOT NULL,
  tile_set_version TEXT NOT NULL,
  players_json TEXT NOT NULL,
  endgame_json TEXT,
  boosts_json TEXT,
  spy_json TEXT,
  show_validity INTEGER,
  finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS placed_tiles (
  game_id TEXT NOT NULL,
  placement TEXT NOT NULL CHECK (placement IN ('board', 'pending')),
  ord INTEGER NOT NULL,
  row_num INTEGER NOT NULL,
  col_num INTEGER NOT NULL,
  token TEXT NOT NULL,
  is_blank INTEGER NOT NULL,
  tile_id TEXT NOT NULL,
  placed_on_turn INTEGER NOT NULL,
  PRIMARY KEY (game_id, placement, ord)
);
CREATE TABLE IF NOT EXISTS racks_bag (
  game_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rack', 'bag')),
  owner TEXT NOT NULL,
  tiles_json TEXT NOT NULL,
  PRIMARY KEY (game_id, kind, owner)
);
CREATE TABLE IF NOT EXISTS move_log (
  game_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  move_json TEXT NOT NULL,
  PRIMARY KEY (game_id, seq)
);
`;

export const KEEP_FINISHED_GAMES = 20;

export interface SaveGameOptions {
  /** Timestamp used for finished-game ordering; tests can pass a fixed value. */
  now?: number;
  /** Number of finished games to keep. Use Infinity to disable pruning. */
  keepFinished?: number;
}

const schemaReady = new WeakSet<DatabaseSync>();

export function ensureSchema(db: DatabaseSync): void {
  if (schemaReady.has(db)) return;
  db.exec(SCHEMA_SQL);
  // Add boost columns to databases made before boosts existed.
  const columns = db.prepare('PRAGMA table_info(games)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'boosts_json')) {
    db.exec('ALTER TABLE games ADD COLUMN boosts_json TEXT');
  }
  if (!columns.some((column) => column.name === 'spy_json')) {
    db.exec('ALTER TABLE games ADD COLUMN spy_json TEXT');
  }
  if (!columns.some((column) => column.name === 'show_validity')) {
    db.exec('ALTER TABLE games ADD COLUMN show_validity INTEGER');
  }
  schemaReady.add(db);
}

export function openDatabase(filename: string): DatabaseSync {
  const db = new DatabaseSync(filename);
  ensureSchema(db);
  return db;
}

export function setLexiconMeta(db: DatabaseSync, key: string, value: string): void {
  ensureSchema(db);
  db.prepare(
    'INSERT INTO lexicon_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function getLexiconMeta(db: DatabaseSync, key: string): string | null {
  ensureSchema(db);
  const row = db.prepare('SELECT value FROM lexicon_meta WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

function deleteGameRows(db: DatabaseSync, gameId: string): void {
  db.prepare('DELETE FROM placed_tiles WHERE game_id = ?').run(gameId);
  db.prepare('DELETE FROM racks_bag WHERE game_id = ?').run(gameId);
  db.prepare('DELETE FROM move_log WHERE game_id = ?').run(gameId);
  db.prepare('DELETE FROM games WHERE game_id = ?').run(gameId);
}

/** Delete finished games beyond the keep limit. The caller owns the transaction. */
function deleteStaleFinished(db: DatabaseSync, keep: number): string[] {
  if (!Number.isFinite(keep) || keep < 0) return [];
  const stale = db
    .prepare(
      `SELECT game_id FROM games
       WHERE status = 'FINISHED'
       ORDER BY finished_at DESC, game_id DESC
       LIMIT -1 OFFSET ?`,
    )
    .all(keep) as Array<{ game_id: string }>;
  for (const row of stale) deleteGameRows(db, row.game_id);
  return stale.map((row) => row.game_id);
}

/**
 * Save the full game in one transaction. This covers committed turns and
 * provisional placements, so a save after every action is exact.
 */
export function saveGame(db: DatabaseSync, state: GameState, opts: SaveGameOptions = {}): void {
  ensureSchema(db);
  const finishedAt = state.status === 'FINISHED' ? (opts.now ?? Date.now()) : null;
  const keepFinished = opts.keepFinished ?? KEEP_FINISHED_GAMES;

  db.exec('BEGIN IMMEDIATE');
  try {
    deleteGameRows(db, state.gameId);

    db.prepare(
      `INSERT INTO games (
        game_id, seed, rng_state, status, current_player_index, turn_number,
        consecutive_scoreless_turns, lexicon_version, tile_set_version,
        players_json, endgame_json, boosts_json, spy_json, show_validity, finished_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      state.gameId,
      state.seed,
      state.rngState,
      state.status,
      state.currentPlayerIndex,
      state.turnNumber,
      state.consecutiveScorelessTurns,
      state.lexiconVersion,
      state.tileSetVersion,
      JSON.stringify(state.players),
      state.endgame === null ? null : JSON.stringify(state.endgame),
      JSON.stringify(state.boostsUsed ?? []),
      state.spyReveal ? JSON.stringify(state.spyReveal) : null,
      state.showValidity === false ? 0 : 1,
      finishedAt,
    );

    const insertPlaced = db.prepare(
      `INSERT INTO placed_tiles (
        game_id, placement, ord, row_num, col_num, token, is_blank, tile_id, placed_on_turn
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const writePlaced = (placement: 'board' | 'pending', tiles: readonly PlacedTile[]) => {
      tiles.forEach((tile, index) => {
        insertPlaced.run(
          state.gameId,
          placement,
          index,
          tile.row,
          tile.col,
          tile.token,
          tile.isBlank ? 1 : 0,
          tile.tileId,
          tile.placedOnTurn,
        );
      });
    };
    writePlaced('board', state.board);
    writePlaced('pending', state.pending);

    const insertTiles = db.prepare(
      'INSERT INTO racks_bag (game_id, kind, owner, tiles_json) VALUES (?, ?, ?, ?)',
    );
    for (const player of state.players) {
      insertTiles.run(state.gameId, 'rack', player.id, JSON.stringify(player.rack));
    }
    insertTiles.run(state.gameId, 'bag', '', JSON.stringify(state.bag));

    const insertMove = db.prepare('INSERT INTO move_log (game_id, seq, move_json) VALUES (?, ?, ?)');
    state.moveLog.forEach((move, index) => {
      insertMove.run(state.gameId, index, JSON.stringify(move));
    });

    deleteStaleFinished(db, keepFinished);

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Apply one action and save only when it succeeds. Use this after every action. */
export function applyAndSave(
  db: DatabaseSync,
  state: GameState,
  action: GameAction,
  ctx: EngineContext,
  opts: SaveGameOptions = {},
): ActionResult {
  const result = applyAction(state, action, ctx);
  if (result.ok) saveGame(db, result.state, opts);
  return result;
}

export function loadGame(db: DatabaseSync, gameId: string): GameState | null {
  ensureSchema(db);
  const header = db.prepare('SELECT * FROM games WHERE game_id = ?').get(gameId) as
    | Record<string, unknown>
    | undefined;
  if (!header) return null;

  const players = JSON.parse(String(header.players_json)) as Player[];
  const tileRows = db
    .prepare('SELECT kind, owner, tiles_json FROM racks_bag WHERE game_id = ?')
    .all(gameId) as Array<{ kind: string; owner: string; tiles_json: string }>;
  const racks = new Map<string, Tile[]>();
  let bag: Tile[] | null = null;
  for (const row of tileRows) {
    const tiles = JSON.parse(row.tiles_json) as Tile[];
    if (row.kind === 'bag') bag = tiles;
    else racks.set(row.owner, tiles);
  }
  if (bag === null) throw new Error(`Saved game "${gameId}" has no bag row`);
  for (const player of players) {
    const rack = racks.get(player.id);
    if (!rack) throw new Error(`Saved game "${gameId}" has no rack for player "${player.id}"`);
    player.rack = rack;
  }

  const placedRows = db
    .prepare(
      `SELECT placement, ord, row_num, col_num, token, is_blank, tile_id, placed_on_turn
       FROM placed_tiles WHERE game_id = ? ORDER BY placement, ord`,
    )
    .all(gameId) as Array<{
    placement: string;
    ord: number;
    row_num: number;
    col_num: number;
    token: string;
    is_blank: number;
    tile_id: string;
    placed_on_turn: number;
  }>;
  const board: PlacedTile[] = [];
  const pending: PlacedTile[] = [];
  for (const row of placedRows) {
    const tile: PlacedTile = {
      row: Number(row.row_num),
      col: Number(row.col_num),
      token: row.token,
      isBlank: Number(row.is_blank) === 1,
      tileId: row.tile_id,
      placedOnTurn: Number(row.placed_on_turn),
    };
    if (row.placement === 'board') board.push(tile);
    else pending.push(tile);
  }

  const moveRows = db
    .prepare('SELECT move_json FROM move_log WHERE game_id = ? ORDER BY seq')
    .all(gameId) as Array<{ move_json: string }>;
  const moveLog = moveRows.map((row) => JSON.parse(row.move_json) as Move);

  return {
    gameId: String(header.game_id),
    seed: Number(header.seed),
    rngState: Number(header.rng_state),
    players,
    board,
    pending,
    bag,
    currentPlayerIndex: Number(header.current_player_index),
    turnNumber: Number(header.turn_number),
    consecutiveScorelessTurns: Number(header.consecutive_scoreless_turns),
    status: header.status as GameState['status'],
    lexiconVersion: String(header.lexicon_version),
    tileSetVersion: String(header.tile_set_version),
    moveLog,
    endgame: header.endgame_json == null ? null : (JSON.parse(String(header.endgame_json)) as GameState['endgame']),
    boostsUsed: header.boosts_json == null ? [] : (JSON.parse(String(header.boosts_json)) as GameState['boostsUsed']),
    spyReveal: header.spy_json == null ? null : (JSON.parse(String(header.spy_json)) as GameState['spyReveal']),
    showValidity: header.show_validity == null ? true : Number(header.show_validity) === 1,
  };
}

/** Remove finished games beyond the keep limit, oldest first. Returns removed ids. */
export function pruneFinishedGames(db: DatabaseSync, keep = KEEP_FINISHED_GAMES): string[] {
  ensureSchema(db);
  db.exec('BEGIN IMMEDIATE');
  try {
    const removed = deleteStaleFinished(db, keep);
    db.exec('COMMIT');
    return removed;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
