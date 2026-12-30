import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyAction } from './turn.ts';
import {
  applyAndSave,
  getLexiconMeta,
  loadGame,
  openDatabase,
  pruneFinishedGames,
  saveGame,
  setLexiconMeta,
} from './storage.ts';
import type { ActionResult, GameAction, GameState } from './state.ts';
import { findGameWithBlankInFirstRack, firstMoveActions, makeContext, makeGame } from './test-utils.ts';

function playScore(result: ActionResult): number {
  return result.move && result.move.type === 'PLAY' ? result.move.score : 0;
}

function closeDb(db: { close(): void }): void {
  try {
    db.close();
  } catch {
    // already closed in the test
  }
}

function makeTempDir(): { dir: string; file: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'shona-engine-'));
  return { dir, file: join(dir, 'game.sqlite'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function play(state: GameState, actions: GameAction[]): GameState {
  const ctx = makeContext();
  let current = state;
  for (const action of actions) {
    const result = applyAction(current, action, ctx);
    assert.equal(result.ok, true, `action ${action.type} failed: ${result.error}`);
    current = result.state;
  }
  return current;
}

test('schema creates the required tables and lexicon_meta stores values', () => {
  const tmp = makeTempDir();
  const db = openDatabase(tmp.file);
  try {
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>
    ).map((row) => row.name);
    for (const name of ['games', 'placed_tiles', 'racks_bag', 'move_log', 'lexicon_meta']) {
      assert.ok(tables.includes(name), `missing table ${name}`);
    }
    assert.equal(getLexiconMeta(db, 'active_version'), null);
    setLexiconMeta(db, 'active_version', '0.1.0');
    assert.equal(getLexiconMeta(db, 'active_version'), '0.1.0');
    setLexiconMeta(db, 'active_version', '0.2.0');
    assert.equal(getLexiconMeta(db, 'active_version'), '0.2.0');
  } finally {
    db.close();
    tmp.cleanup();
  }
});

test('saveGame and loadGame round-trip initial and committed state', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  let db = openDatabase(tmp.file);
  try {
    let state = makeGame({ gameId: 'round-trip', seed: 555 });
    saveGame(db, state);
    assert.deepEqual(loadGame(db, 'round-trip'), state);
    assert.equal(loadGame(db, 'missing'), null);

    const actions = firstMoveActions(state);
    assert.ok(actions);
    state = play(state, actions);
    state = play(state, [{ type: 'SUBMIT' }]);
    saveGame(db, state);
    db.close();
    db = openDatabase(tmp.file);
    const loaded = loadGame(db, 'round-trip');
    assert.ok(loaded);
    assert.deepEqual(loaded, state);
    assert.equal(loaded.board.length, 2);
    assert.equal(loaded.players[0].score, 4);
    assert.equal(loaded.moveLog.length, 1);
    assert.equal(loaded.bag.length, 84);

    state = play(state, [{ type: 'PASS' }]);
    saveGame(db, state);
    db.close();
    db = openDatabase(tmp.file);
    assert.deepEqual(loadGame(db, 'round-trip'), state);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('provisional placement saves and resumes, and submit scores the same as before the kill', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  const initial = makeGame({ gameId: 'mid-turn', seed: 777 });
  const actions = firstMoveActions(initial);
  assert.ok(actions);
  const provisional = play(initial, actions);

  let db = openDatabase(tmp.file);
  try {
    saveGame(db, provisional);
    db.close();
    db = openDatabase(tmp.file);
    const resumed = loadGame(db, 'mid-turn');
    assert.ok(resumed);
    assert.deepEqual(resumed, provisional);
    assert.equal(resumed.pending.length, 2);
    assert.equal(resumed.players[0].rack.length, 5);

    const beforeKill = applyAction(provisional, { type: 'SUBMIT' }, ctx);
    const afterResume = applyAction(resumed, { type: 'SUBMIT' }, ctx);
    assert.equal(beforeKill.ok, true, beforeKill.error);
    assert.equal(afterResume.ok, true, afterResume.error);
    assert.equal(playScore(afterResume), playScore(beforeKill));
    assert.equal(playScore(afterResume), 4);
    assert.deepEqual(afterResume.state, beforeKill.state);

    saveGame(db, afterResume.state);
    db.close();
    db = openDatabase(tmp.file);
    assert.deepEqual(loadGame(db, 'mid-turn'), afterResume.state);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('applyAndSave saves provisional and committed actions and skips failed ones', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  const db = openDatabase(tmp.file);
  try {
    const state = makeGame({ gameId: 'apply-save', seed: 606 });
    const actions = firstMoveActions(state);
    assert.ok(actions);

    let result = applyAndSave(db, state, actions[0], ctx);
    assert.equal(result.ok, true, result.error);
    let loaded = loadGame(db, 'apply-save');
    assert.ok(loaded);
    assert.deepEqual(loaded, result.state);
    assert.equal(loaded.pending.length, 1);

    const bad = applyAndSave(db, loaded, { type: 'PLACE_TILE', tileId: 'nope', row: 8, col: 8 }, ctx);
    assert.equal(bad.ok, false);
    assert.deepEqual(loadGame(db, 'apply-save'), loaded, 'a failed action does not change the saved state');

    result = applyAndSave(db, loaded, actions[1], ctx);
    assert.equal(result.ok, true, result.error);
    result = applyAndSave(db, result.state, { type: 'SUBMIT' }, ctx);
    assert.equal(result.ok, true, result.error);
    assert.equal(playScore(result), 4);

    loaded = loadGame(db, 'apply-save');
    assert.ok(loaded);
    assert.deepEqual(loaded, result.state);
    assert.equal(loaded.board.length, 2);
    assert.equal(loaded.players[0].score, 4);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('a blank provisional placement saves and resumes', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  const state = findGameWithBlankInFirstRack();
  assert.ok(state);
  const blank = state.players[0].rack.find((tile) => tile.isBlank)!;

  let result = applyAction(state, { type: 'PLACE_TILE', tileId: blank.id, row: 8, col: 8, blankToken: 'g' }, ctx);
  assert.equal(result.ok, true, result.error);
  const partner = result.state.players[0].rack.find((tile) => !tile.isBlank)!;
  result = applyAction(result.state, { type: 'PLACE_TILE', tileId: partner.id, row: 8, col: 9 }, ctx);
  assert.equal(result.ok, true, result.error);

  let db = openDatabase(tmp.file);
  try {
    saveGame(db, result.state);
    db.close();
    db = openDatabase(tmp.file);
    const loaded = loadGame(db, state.gameId);
    assert.ok(loaded);
    assert.deepEqual(loaded, result.state);
    assert.equal(loaded.pending[0].isBlank, true);
    assert.equal(loaded.pending[0].token, 'g');

    const submitted = applyAction(loaded, { type: 'SUBMIT' }, ctx);
    assert.equal(submitted.ok, true, submitted.error);
    assert.equal(playScore(submitted), 2, 'blank is 0, partner is 1, centre DW doubles to 2');
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('a failed save rolls back and keeps the previous saved state', () => {
  const tmp = makeTempDir();
  const db = openDatabase(tmp.file);
  try {
    const state = makeGame({ gameId: 'rollback', seed: 11 });
    saveGame(db, state);
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const bad = { ...state, endgame: circular as unknown as GameState['endgame'] };
    assert.throws(() => saveGame(db, bad));
    assert.deepEqual(loadGame(db, 'rollback'), state);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('loadGame fails when rack or bag rows are missing', () => {
  const tmp = makeTempDir();
  const db = openDatabase(tmp.file);
  try {
    const state = makeGame({ gameId: 'partial', seed: 12 });
    saveGame(db, state);
    db.prepare("DELETE FROM racks_bag WHERE game_id = ? AND kind = 'bag'").run('partial');
    assert.throws(() => loadGame(db, 'partial'), /no bag row/);

    saveGame(db, state);
    db.prepare("DELETE FROM racks_bag WHERE game_id = ? AND kind = 'rack' AND owner = ?").run('partial', 'p2');
    assert.throws(() => loadGame(db, 'partial'), /no rack for player "p2"/);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('save/resume keeps the seeded rng stream for a later exchange', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  let db = openDatabase(tmp.file);
  try {
    let state = makeGame({ gameId: 'rng-resume', seed: 909 });
    const first = firstMoveActions(state);
    assert.ok(first);
    state = play(state, [...first, { type: 'SUBMIT' }]);
    assert.equal(state.currentPlayerIndex, 1);

    const exchange: GameAction = {
      type: 'EXCHANGE',
      tileIds: state.players[1].rack.slice(0, 2).map((tile) => tile.id),
    };
    saveGame(db, state);
    db.close();
    db = openDatabase(tmp.file);
    const resumed = loadGame(db, 'rng-resume');
    assert.ok(resumed);
    assert.deepEqual(resumed, state);

    const liveResult = applyAction(state, exchange, ctx);
    const resumedResult = applyAction(resumed, exchange, ctx);
    assert.equal(liveResult.ok, true, liveResult.error);
    assert.equal(resumedResult.ok, true, resumedResult.error);
    assert.deepEqual(resumedResult.state, liveResult.state);
    assert.equal(resumedResult.state.bag.length, state.bag.length);
    assert.deepEqual(
      resumedResult.state.players[1].rack.map((tile) => tile.id),
      liveResult.state.players[1].rack.map((tile) => tile.id),
    );
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('a full seeded game saved and reopened after every action matches an uninterrupted game', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  let uninterrupted = makeGame({ gameId: 'seeded-resume', seed: 2468 });
  let resumed = makeGame({ gameId: 'seeded-resume', seed: 2468 });
  const first = firstMoveActions(uninterrupted);
  assert.ok(first);
  const script: GameAction[] = [
    ...first,
    { type: 'SUBMIT' },
    ...Array.from({ length: 6 }, () => ({ type: 'PASS' }) as GameAction),
  ];

  let db = openDatabase(tmp.file);
  try {
    for (let i = 0; i < script.length; i++) {
      const live = applyAction(uninterrupted, script[i], ctx);
      assert.equal(live.ok, true, live.error);
      uninterrupted = live.state;

      const next = applyAction(resumed, script[i], ctx);
      assert.equal(next.ok, true, next.error);
      resumed = next.state;

      saveGame(db, resumed);
      db.close();
      db = openDatabase(tmp.file);
      const loaded = loadGame(db, 'seeded-resume');
      assert.ok(loaded, `game loads after action ${i}`);
      assert.deepEqual(loaded, resumed, `state matches after action ${i}`);
      resumed = loaded;
    }
    assert.equal(resumed.status, 'FINISHED');
    assert.deepEqual(resumed, uninterrupted);
    assert.ok(resumed.endgame);
    assert.equal(resumed.endgame.reason, 'SCORELESS_TURNS');
    assert.equal(resumed.moveLog.length, 7);
  } finally {
    closeDb(db);
    tmp.cleanup();
  }
});

test('finished games are pruned to the latest 20, with child rows removed', () => {
  const tmp = makeTempDir();
  const ctx = makeContext();
  const db = openDatabase(tmp.file);
  try {
    for (let i = 1; i <= 22; i++) {
      let state = makeGame({ gameId: `game-${i}`, seed: i });
      for (let pass = 0; pass < 6; pass++) {
        const result = applyAction(state, { type: 'PASS' }, ctx);
        assert.equal(result.ok, true, result.error);
        state = result.state;
      }
      assert.equal(state.status, 'FINISHED');
      saveGame(db, state, { now: 1000 + i });
    }

    const count = (db.prepare("SELECT COUNT(*) AS n FROM games WHERE status = 'FINISHED'").get() as { n: number }).n;
    assert.equal(count, 20);
    assert.equal(loadGame(db, 'game-1'), null);
    assert.equal(loadGame(db, 'game-2'), null);
    assert.ok(loadGame(db, 'game-3'));
    assert.ok(loadGame(db, 'game-22'));

    for (const table of ['placed_tiles', 'racks_bag', 'move_log']) {
      const rows = (
        db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE game_id IN ('game-1', 'game-2')`).get() as { n: number }
      ).n;
      assert.equal(rows, 0, `${table} rows removed for pruned games`);
    }

    const removed = pruneFinishedGames(db, 2);
    assert.equal(removed.length, 18);
    assert.ok(loadGame(db, 'game-22'));
    assert.ok(loadGame(db, 'game-21'));
    assert.equal(loadGame(db, 'game-20'), null);
  } finally {
    db.close();
    tmp.cleanup();
  }
});
