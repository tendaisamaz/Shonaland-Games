import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LexiconIndex } from '../../core/src/lexicon.ts';
import type { TileSet } from '../../core/src/tileset.ts';
import { applyAction } from './turn.ts';
import { computeEndgame } from './endgame.ts';
import {
  checkResumeCompatibility,
  cloneGameState,
  createGame,
  totalTilesInPlay,
  type ActionResult,
  type GameAction,
  type GameState,
} from './state.ts';
import {
  SMALL_TILESET,
  TEST_LEXICON,
  TEST_TILESET,
  findGameWithBlankInFirstRack,
  firstMoveActions,
  makeContext,
  makeGame,
  rackTile,
} from './test-utils.ts';

function allTileIds(state: GameState): string[] {
  return [
    ...state.board.map((tile) => tile.tileId),
    ...state.pending.map((tile) => tile.tileId),
    ...state.players.flatMap((player) => player.rack.map((tile) => tile.id)),
    ...state.bag.map((tile) => tile.id),
  ];
}

function assertTileConservation(state: GameState, expectedTotal: number): void {
  const ids = allTileIds(state);
  assert.equal(ids.length, expectedTotal, 'no tile is lost or duplicated');
  assert.equal(new Set(ids).size, ids.length, 'all tile ids are unique');
  assert.equal(totalTilesInPlay(state), expectedTotal);
}

function playScore(result: ActionResult): number {
  return result.move && result.move.type === 'PLAY' ? result.move.score : 0;
}

test('createGame: same seed gives the same game and different seeds differ', () => {
  const a = makeGame({ seed: 42, gameId: 'a' });
  const b = makeGame({ seed: 42, gameId: 'a' });
  assert.deepEqual(a, b);
  const c = makeGame({ seed: 43, gameId: 'a' });
  assert.notDeepEqual(a.players.map((p) => p.rack), c.players.map((p) => p.rack));
  assert.notDeepEqual(a.bag, c.bag);
});

test('createGame: initial bag, racks and metadata follow the rules', () => {
  const state = makeGame({ seed: 99 });
  assert.equal(state.status, 'IN_PROGRESS');
  assert.equal(state.turnNumber, 1);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.consecutiveScorelessTurns, 0);
  assert.equal(state.lexiconVersion, '0.1.0-test');
  assert.equal(state.tileSetVersion, TEST_TILESET.version);
  assert.equal(state.players.length, 2);
  assert.equal(state.players[0].rack.length, 7);
  assert.equal(state.players[1].rack.length, 7);
  assert.equal(state.bag.length, 100 - 14);
  assertTileConservation(state, 100);
  assert.equal(state.moveLog.length, 0);
  assert.equal(state.endgame, null);
});

test('createGame: rejects bad player counts and bad seeds', () => {
  assert.throws(() => makeGame({ players: [{ id: 'p1', name: 'One' }] }));
  assert.throws(() => makeGame({ seed: -1 }));
  assert.throws(() => makeGame({ seed: 1.5 }));
  assert.throws(() => makeGame({ players: [{ id: 'p1', name: 'One' }, { id: 'p1', name: 'Two' }] }));
});

test('createGame: supports 2 to 4 players and a chosen first player', () => {
  const players = [
    { id: 'p1', name: 'One' },
    { id: 'p2', name: 'Two' },
    { id: 'p3', name: 'Three' },
    { id: 'p4', name: 'Four', isBot: true },
  ];
  const state = makeGame({ players, seed: 5, firstPlayerIndex: 2 });
  assert.equal(state.players.length, 4);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(state.players[3].isBot, true);
  assert.equal(state.players.every((p) => p.rack.length === 7), true);
  assert.equal(state.bag.length, 100 - 28);
  assertTileConservation(state, 100);
});

test('PLACE_TILE moves a rack tile to pending and rejects bad placements', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 7 });
  const tile = state.players[0].rack[0];

  const outside = applyAction(state, { type: 'PLACE_TILE', tileId: tile.id, row: 0, col: 8 }, ctx);
  assert.equal(outside.ok, false);
  assert.equal(outside.error, 'OUT_OF_BOUNDS');
  assert.deepEqual(outside.state, state);

  const missing = applyAction(state, { type: 'PLACE_TILE', tileId: 'nope', row: 8, col: 8 }, ctx);
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'TILE_NOT_IN_RACK');
  assert.deepEqual(missing.state, state);

  const placed = applyAction(state, { type: 'PLACE_TILE', tileId: tile.id, row: 8, col: 8 }, ctx);
  assert.equal(placed.ok, true);
  assert.equal(placed.state.players[0].rack.length, 6);
  assert.equal(placed.state.pending.length, 1);
  assert.equal(placed.state.pending[0].tileId, tile.id);
  assert.equal(placed.state.pending[0].token, tile.token);
  assert.equal(placed.state.pending[0].placedOnTurn, 1);
  assertTileConservation(placed.state, 100);

  const occupied = applyAction(placed.state, { type: 'PLACE_TILE', tileId: placed.state.players[0].rack[0].id, row: 8, col: 8 }, ctx);
  assert.equal(occupied.ok, false);
  assert.equal(occupied.error, 'CELL_OCCUPIED');
  assert.deepEqual(occupied.state, placed.state);

  const recalled = applyAction(placed.state, { type: 'RECALL_TILES' }, ctx);
  assert.equal(recalled.ok, true);
  assert.equal(recalled.state.pending.length, 0);
  assert.equal(recalled.state.players[0].rack.length, 7);
  assert.deepEqual(
    recalled.state.players[0].rack.map((t) => t.id).sort(),
    state.players[0].rack.map((t) => t.id).sort(),
  );
  assertTileConservation(recalled.state, 100);
});

test('blank tile needs a valid token, then scores zero and returns to blank on recall', () => {
  const ctx = makeContext();
  const state = findGameWithBlankInFirstRack();
  assert.ok(state, 'expected to find a seed with a blank in the first rack');

  const blank = state.players[0].rack.find((tile) => tile.isBlank)!;
  const missing = applyAction(state, { type: 'PLACE_TILE', tileId: blank.id, row: 8, col: 8 }, ctx);
  assert.equal(missing.error, 'BLANK_NEEDS_TOKEN');
  const bad = applyAction(state, { type: 'PLACE_TILE', tileId: blank.id, row: 8, col: 8, blankToken: 'x' }, ctx);
  assert.equal(bad.error, 'INVALID_BLANK_TOKEN');

  const placed = applyAction(state, { type: 'PLACE_TILE', tileId: blank.id, row: 8, col: 8, blankToken: 'g' }, ctx);
  assert.equal(placed.ok, true);
  assert.equal(placed.state.pending[0].token, 'g');
  assert.equal(placed.state.pending[0].isBlank, true);

  const recalled = applyAction(placed.state, { type: 'RECALL_TILES' }, ctx);
  assert.equal(recalled.ok, true);
  const back = recalled.state.players[0].rack.find((tile) => tile.id === blank.id)!;
  assert.equal(back.token, null);
  assert.equal(back.isBlank, true);

  // Blank + one normal tile across the centre: blank is 0 points, normal is 1, DW doubles to 2.
  const partner = placed.state.players[0].rack.find((tile) => !tile.isBlank)!;
  const second = applyAction(placed.state, { type: 'PLACE_TILE', tileId: partner.id, row: 8, col: 9 }, ctx);
  assert.equal(second.ok, true);
  const submitted = applyAction(second.state, { type: 'SUBMIT' }, ctx);
  assert.equal(submitted.ok, true, submitted.error);
  assert.equal(playScore(submitted), 2);
});

test('SUBMIT commits a valid first move and advances the turn', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 123 });
  const actions = firstMoveActions(state);
  assert.ok(actions);
  const placed = applyAction(applyAction(applyAction(state, actions[0], ctx).state, actions[1], ctx).state, { type: 'SUBMIT' }, ctx);
  assert.equal(placed.ok, true);
  const next = placed.state;
  assert.equal(next.board.length, 2);
  assert.equal(next.pending.length, 0);
  assert.equal(next.players[0].score, 4, 'two 1-point tiles on the DW centre score 4');
  assert.equal(next.players[0].rack.length, 7);
  assert.equal(next.bag.length, 84, 'two tiles drawn after placing two');
  assert.equal(next.currentPlayerIndex, 1);
  assert.equal(next.turnNumber, 2);
  assert.equal(next.consecutiveScorelessTurns, 0);
  assert.equal(next.moveLog.length, 1);
  assert.equal(next.moveLog[0].type, 'PLAY');
  if (next.moveLog[0].type === 'PLAY') {
    assert.equal(next.moveLog[0].score, 4);
    assert.equal(next.moveLog[0].placed.length, 2);
    assert.equal(next.moveLog[0].words.length, 1);
    assert.equal(next.moveLog[0].bingo, false);
  }
  assertTileConservation(next, 100);
});

test('SUBMIT rejects invalid placements with no state change', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 123 });
  const noTiles = applyAction(state, { type: 'SUBMIT' }, ctx);
  assert.equal(noTiles.ok, false);
  assert.equal(noTiles.error, 'NO_TILES');
  assert.deepEqual(noTiles.state, state);

  const first = applyAction(state, { type: 'PLACE_TILE', tileId: state.players[0].rack[0].id, row: 8, col: 8 }, ctx);
  const tooShort = applyAction(first.state, { type: 'SUBMIT' }, ctx);
  assert.equal(tooShort.ok, false);
  assert.equal(tooShort.error, 'TOO_SHORT');
  assert.deepEqual(tooShort.state, first.state);
  assert.equal(tooShort.state.pending.length, 1);

  const t1 = state.players[0].rack[0];
  const t2 = state.players[0].rack[1];
  let off = applyAction(state, { type: 'PLACE_TILE', tileId: t1.id, row: 8, col: 9 }, ctx).state;
  off = applyAction(off, { type: 'PLACE_TILE', tileId: t2.id, row: 8, col: 10 }, ctx).state;
  const offCentre = applyAction(off, { type: 'SUBMIT' }, ctx);
  assert.equal(offCentre.ok, false);
  assert.equal(offCentre.error, 'OFF_CENTRE');
  assert.deepEqual(offCentre.state, off);

  const strictLexicon = new LexiconIndex([{ display: 'gore' }]);
  const strictCtx = makeContext(strictLexicon);
  let placed = applyAction(state, { type: 'PLACE_TILE', tileId: t1.id, row: 8, col: 8 }, ctx).state;
  placed = applyAction(placed, { type: 'PLACE_TILE', tileId: t2.id, row: 8, col: 9 }, ctx).state;
  const notWord = applyAction(placed, { type: 'SUBMIT' }, strictCtx);
  assert.equal(notWord.ok, false);
  assert.equal(notWord.error, 'NOT_IN_LEXICON');
  assert.ok(notWord.word);
  assert.deepEqual(notWord.state, placed);
});

test('PASS advances the turn, logs the move and ends after 6 scoreless turns', () => {
  const ctx = makeContext();
  let state = makeGame({ seed: 8 });
  state = applyAction(state, { type: 'PASS' }, ctx).state;
  assert.equal(state.consecutiveScorelessTurns, 1);
  assert.equal(state.currentPlayerIndex, 1);
  state = applyAction(state, { type: 'PASS' }, ctx).state;
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.turnNumber, 3);
  assert.equal(state.consecutiveScorelessTurns, 2);

  const pending = applyAction(state, { type: 'PLACE_TILE', tileId: state.players[0].rack[0].id, row: 8, col: 8 }, ctx).state;
  const blockedPass = applyAction(pending, { type: 'PASS' }, ctx);
  assert.equal(blockedPass.ok, false);
  assert.equal(blockedPass.error, 'TILES_PLACED');

  const actions = firstMoveActions(state);
  assert.ok(actions);
  let played = state;
  for (const action of actions) played = applyAction(played, action, ctx).state;
  played = applyAction(played, { type: 'SUBMIT' }, ctx).state;
  assert.equal(played.consecutiveScorelessTurns, 0, 'a valid play resets the scoreless counter');

  for (let i = 0; i < 5; i++) {
    played = applyAction(played, { type: 'PASS' }, ctx).state;
    assert.equal(played.status, 'IN_PROGRESS');
  }
  assert.equal(played.consecutiveScorelessTurns, 5);
  const final = applyAction(played, { type: 'PASS' }, ctx).state;
  assert.equal(final.status, 'FINISHED');
  assert.ok(final.endgame);
  assert.equal(final.endgame.reason, 'SCORELESS_TURNS');
  assert.equal(final.endgame.endedByPlayerId, null);
  assert.equal(final.endgame.penaltiesApplied, true);
  assert.equal(final.moveLog.at(-1)?.type, 'PASS');
  assertTileConservation(final, 100);

  const frozen = applyAction(final, { type: 'PASS' }, ctx);
  assert.equal(frozen.ok, false);
  assert.equal(frozen.error, 'GAME_FINISHED');
  assert.deepEqual(frozen.state, final);
});

test('SHUFFLE_RACK keeps the same tiles and changes the rng state', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 321 });
  const shuffled = applyAction(state, { type: 'SHUFFLE_RACK' }, ctx);
  assert.equal(shuffled.ok, true);
  assert.notEqual(shuffled.state.rngState, state.rngState);
  assert.deepEqual(shuffled.state.players[0].rack.map((t) => t.id).sort(), state.players[0].rack.map((t) => t.id).sort());
  assert.equal(shuffled.state.players[0].score, 0);
  assert.equal(shuffled.state.turnNumber, state.turnNumber);
});

test('EXCHANGE validates the tiles and bag, then swaps, shuffles and ends the turn', () => {
  const ctx = makeContext(TEST_LEXICON, SMALL_TILESET);
  const state = makeGame({ seed: 44, tileSet: SMALL_TILESET });
  assert.equal(state.bag.length, 4, '18 tiles minus 14 dealt leaves 4 in the bag');
  const rack = state.players[0].rack;
  const ids = rack.map((tile) => tile.id);

  const pending = applyAction(state, { type: 'PLACE_TILE', tileId: ids[0], row: 8, col: 8 }, ctx).state;
  const withPending = applyAction(pending, { type: 'EXCHANGE', tileIds: [ids[1]] }, ctx);
  assert.equal(withPending.error, 'TILES_PLACED');

  assert.equal(applyAction(state, { type: 'EXCHANGE', tileIds: [] }, ctx).error, 'NO_TILES_SELECTED');
  assert.equal(applyAction(state, { type: 'EXCHANGE', tileIds: [ids[0], ids[0]] }, ctx).error, 'DUPLICATE_TILE');
  assert.equal(applyAction(state, { type: 'EXCHANGE', tileIds: ['nope'] }, ctx).error, 'TILE_NOT_IN_RACK');
  const tooMany = applyAction(state, { type: 'EXCHANGE', tileIds: ids.slice(0, 5) }, ctx);
  assert.equal(tooMany.error, 'BAG_TOO_SMALL');
  assert.deepEqual(tooMany.state, state);

  const exchanged = applyAction(state, { type: 'EXCHANGE', tileIds: ids.slice(0, 3) }, ctx);
  assert.equal(exchanged.ok, true, exchanged.error);
  assert.equal(exchanged.state.bag.length, 4);
  assert.equal(exchanged.state.players[0].rack.length, 7);
  assert.equal(exchanged.state.currentPlayerIndex, 1);
  assert.equal(exchanged.state.turnNumber, 2);
  assert.equal(exchanged.state.consecutiveScorelessTurns, 1);
  assert.notEqual(exchanged.state.rngState, state.rngState);
  assert.equal(exchanged.state.moveLog.length, 1);
  assert.equal(exchanged.state.moveLog[0].type, 'EXCHANGE');
  const selected = new Set(ids.slice(0, 3));
  assert.equal(
    exchanged.state.players[0].rack.some((tile) => selected.has(tile.id)),
    false,
    'exchanged tiles do not return to the rack on the same turn',
  );
  assertTileConservation(exchanged.state, 18);
});

test('six exchanges end the game as scoreless turns', () => {
  const ctx = makeContext(TEST_LEXICON, SMALL_TILESET);
  let state = makeGame({ seed: 45, tileSet: SMALL_TILESET });
  for (let i = 1; i <= 6; i++) {
    const tileId = state.players[state.currentPlayerIndex].rack[0].id;
    const result = applyAction(state, { type: 'EXCHANGE', tileIds: [tileId] }, ctx);
    assert.equal(result.ok, true, result.error);
    state = result.state;
    assert.equal(state.consecutiveScorelessTurns, i);
    assert.equal(state.status, i === 6 ? 'FINISHED' : 'IN_PROGRESS');
  }
  assert.ok(state.endgame);
  assert.equal(state.endgame.reason, 'SCORELESS_TURNS');
  assert.equal(state.moveLog.length, 6);
  assertTileConservation(state, 18);
});

test('USE_BOOST rejects an unknown boost and makes no state change', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 1 });
  const result = applyAction(state, { type: 'USE_BOOST', boost: 'x' as 'HINT' }, ctx);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'BOOST_UNKNOWN');
  assert.deepEqual(result.state, state);
});

test('computeEndgame: rack-out penalty and bonus breakdown, plus no-penalty mode', () => {
  const base = makeGame({ seed: 2 });
  const state: GameState = {
    ...base,
    players: [
      { id: 'p1', name: 'Player 1', rack: [], score: 10, isBot: false },
      { id: 'p2', name: 'Player 2', rack: [rackTile('g'), rackTile('o'), rackTile('r')], score: 20, isBot: false },
    ],
  };

  const result = computeEndgame(state, 'RACK_OUT', TEST_TILESET);
  assert.equal(result.reason, 'RACK_OUT');
  assert.equal(result.endedByPlayerId, 'p1');
  assert.equal(result.penaltiesApplied, true);
  assert.deepEqual(result.breakdown, [
    { playerId: 'p1', name: 'Player 1', gameScore: 10, rackValue: 0, rackBonus: 3, finalScore: 13 },
    { playerId: 'p2', name: 'Player 2', gameScore: 20, rackValue: 3, rackBonus: 0, finalScore: 17 },
  ]);
  assert.deepEqual(result.winnerIds, ['p2']);

  const simplified = computeEndgame(state, 'RACK_OUT', TEST_TILESET, { applyPenalties: false });
  assert.equal(simplified.penaltiesApplied, false);
  assert.equal(simplified.breakdown[0].finalScore, 10);
  assert.equal(simplified.breakdown[0].rackBonus, 0);
  assert.equal(simplified.breakdown[1].finalScore, 20);
  assert.deepEqual(simplified.winnerIds, ['p2']);

  const scoreless = computeEndgame(
    {
      ...state,
      players: [
        { id: 'p1', name: 'Player 1', rack: [rackTile('g')], score: 10, isBot: false },
        { id: 'p2', name: 'Player 2', rack: [rackTile('g'), rackTile('o'), rackTile('r')], score: 20, isBot: false },
      ],
    },
    'SCORELESS_TURNS',
    TEST_TILESET,
  );
  assert.equal(scoreless.endedByPlayerId, null);
  assert.equal(scoreless.breakdown[0].finalScore, 9);
  assert.equal(scoreless.breakdown[0].rackBonus, 0);
  assert.equal(scoreless.breakdown[1].finalScore, 17);
  assert.deepEqual(scoreless.winnerIds, ['p2']);
});

test('a last play with an empty bag ends the game as RACK_OUT and applies final scores', () => {
  const ctx = makeContext();
  const base = makeGame({ seed: 3 });
  const state: GameState = {
    ...base,
    board: [
      { row: 8, col: 8, token: 'g', isBlank: false, tileId: 'board-g', placedOnTurn: 1 },
      { row: 8, col: 9, token: 'o', isBlank: false, tileId: 'board-o', placedOnTurn: 1 },
    ],
    pending: [],
    bag: [],
    players: [
      { id: 'p1', name: 'Player 1', rack: [rackTile('r'), rackTile('e')], score: 0, isBot: false },
      { id: 'p2', name: 'Player 2', rack: [rackTile('g')], score: 0, isBot: false },
    ],
    currentPlayerIndex: 0,
    turnNumber: 2,
    status: 'IN_PROGRESS',
    endgame: null,
    moveLog: [],
  };

  let current = state;
  for (const action of [
    { type: 'PLACE_TILE', tileId: 'tile-r', row: 8, col: 10 },
    { type: 'PLACE_TILE', tileId: 'tile-e', row: 8, col: 11 },
    { type: 'SUBMIT' },
  ] as GameAction[]) {
    const result = applyAction(current, action, ctx);
    assert.equal(result.ok, true, result.error);
    current = result.state;
  }

  assert.equal(current.status, 'FINISHED');
  assert.ok(current.endgame);
  assert.equal(current.endgame.reason, 'RACK_OUT');
  assert.equal(current.endgame.endedByPlayerId, 'p1');
  assert.equal(current.players[0].score, 5, 'gore scores 4, plus 1 bonus from the opponent rack');
  assert.equal(current.players[1].score, -1);
  assert.deepEqual(current.endgame.winnerIds, ['p1']);
  assert.equal(current.moveLog.length, 1);
  assert.equal(current.moveLog[0].type, 'PLAY');
  const lastMove = current.moveLog[0];
  if (lastMove.type === 'PLAY') {
    assert.equal(lastMove.score, 4);
    assert.deepEqual(lastMove.words, [{ text: 'gore', axis: 'H' }]);
  }
});

test('checkResumeCompatibility warns on a word list change and blocks a tile set change', () => {
  const state = makeGame({ seed: 1 });
  const same = checkResumeCompatibility(state, {
    lexiconVersion: state.lexiconVersion,
    tileSetVersion: state.tileSetVersion,
  });
  assert.equal(same.canResume, true);
  assert.equal(same.wordListChanged, false);
  assert.equal(same.tileSetChanged, false);
  assert.deepEqual(same.warnings, []);

  const words = checkResumeCompatibility(state, { lexiconVersion: '0.2.0', tileSetVersion: state.tileSetVersion });
  assert.equal(words.canResume, true);
  assert.equal(words.wordListChanged, true);
  assert.equal(words.tileSetChanged, false);
  assert.equal(words.warnings.length, 1);
  assert.match(words.warnings[0], /lexicon/);

  const tiles = checkResumeCompatibility(state, { lexiconVersion: state.lexiconVersion, tileSetVersion: '2.0.0' });
  assert.equal(tiles.canResume, false, 'a tile set change allows Discard only (WF-13)');
  assert.equal(tiles.tileSetChanged, true);
  assert.equal(tiles.warnings.length, 1);
  assert.match(tiles.warnings[0], /tile set/);

  const both = checkResumeCompatibility(state, { lexiconVersion: '0.2.0', tileSetVersion: '2.0.0' });
  assert.equal(both.canResume, false);
  assert.equal(both.warnings.length, 2);
});

test('seeded games terminate with valid scores and conserve tiles', () => {
  const ctx = makeContext();
  for (let seed = 1; seed <= 100; seed++) {
    let state = makeGame({ seed, gameId: `seeded-${seed}` });
    const actions = firstMoveActions(state);
    assert.ok(actions, `seed ${seed} has a first move`);
    for (const action of actions) {
      const result = applyAction(state, action, ctx);
      assert.equal(result.ok, true, result.error);
      state = result.state;
    }
    const submitted = applyAction(state, { type: 'SUBMIT' }, ctx);
    assert.equal(submitted.ok, true, submitted.error);
    assert.equal(playScore(submitted), 4);
    state = submitted.state;

    let turns = 0;
    while (state.status === 'IN_PROGRESS' && turns < 12) {
      const result = applyAction(state, { type: 'PASS' }, ctx);
      assert.equal(result.ok, true, result.error);
      state = result.state;
      turns++;
    }
    assert.equal(state.status, 'FINISHED', `seed ${seed} terminates`);
    assert.ok(state.endgame);
    assert.equal(state.endgame.reason, 'SCORELESS_TURNS');
    for (const entry of state.endgame.breakdown) {
      assert.equal(Number.isInteger(entry.finalScore), true);
      const player = state.players.find((p) => p.id === entry.playerId)!;
      assert.equal(player.score, entry.finalScore);
    }
    assert.ok(state.endgame.winnerIds.length >= 1);
    assertTileConservation(state, 100);
  }
});

test('the same seed with the same actions ends in the same final state', () => {
  const ctx = makeContext();
  const run = (seed: number): GameState => {
    let state = makeGame({ seed, gameId: 'repeat' });
    const actions = firstMoveActions(state);
    assert.ok(actions);
    for (const action of actions) state = applyAction(state, action, ctx).state;
    state = applyAction(state, { type: 'SUBMIT' }, ctx).state;
    for (let i = 0; i < 6; i++) state = applyAction(state, { type: 'PASS' }, ctx).state;
    return state;
  };
  const first = run(77);
  const second = run(77);
  assert.equal(first.status, 'FINISHED');
  assert.deepEqual(first, second);
});

test('createGame accepts a custom tile set total and validates the bag counts', () => {
  const custom: TileSet = {
    version: 'custom-1',
    points: { g: 2, o: 3 },
    counts: { g: 8, o: 8 },
    blankCount: 1,
  };
  const state = createGame(
    { gameId: 'custom', seed: 1, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], lexiconVersion: 'v1' },
    custom,
  );
  assert.equal(state.tileSetVersion, 'custom-1');
  assert.equal(state.bag.length, 3, '17 tiles minus two racks of 7 leaves 3');
  assert.equal(state.players[0].rack.length, 7);
  assert.equal(state.players[1].rack.length, 7);
  assertTileConservation(state, 17);
});

test('a seeded 4-player game runs to the end and conserves tiles', () => {
  const ctx = makeContext();
  const players = [
    { id: 'p1', name: 'One' },
    { id: 'p2', name: 'Two' },
    { id: 'p3', name: 'Three' },
    { id: 'p4', name: 'Four' },
  ];
  let state = makeGame({ gameId: 'four-player', seed: 5, players });
  const actions = firstMoveActions(state);
  assert.ok(actions);
  for (const action of actions) state = applyAction(state, action, ctx).state;
  const submitted = applyAction(state, { type: 'SUBMIT' }, ctx);
  assert.equal(submitted.ok, true, submitted.error);
  state = submitted.state;
  for (let i = 0; i < 6; i++) {
    const result = applyAction(state, { type: 'PASS' }, ctx);
    assert.equal(result.ok, true, result.error);
    state = result.state;
  }
  assert.equal(state.status, 'FINISHED');
  assert.ok(state.endgame);
  assert.equal(state.endgame.breakdown.length, 4);
  assertTileConservation(state, 100);
});

test('cloneGameState makes an independent deep copy', () => {
  const state = makeGame({ seed: 10 });
  const copy = cloneGameState(state);
  copy.players[0].rack.pop();
  copy.players[0].score = 99;
  assert.notEqual(state.players[0].rack.length, copy.players[0].rack.length);
  assert.equal(state.players[0].score, 0);
});
