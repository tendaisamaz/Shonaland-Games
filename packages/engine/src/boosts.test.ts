import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction } from './turn.ts';
import { makeContext, makeGame } from './test-utils.ts';
import { boostRemaining, boostUsedCount, BOOST_CAPS, pickSpyTiles, boostPick } from './boosts.ts';

test('Hint and Show where share one cap of 3 uses', () => {
  const ctx = makeContext();
  let state = makeGame();
  for (let i = 0; i < 2; i++) {
    const hint = applyAction(state, { type: 'USE_BOOST', boost: 'HINT' }, ctx);
    assert.equal(hint.ok, true);
    state = hint.state;
  }
  const where = applyAction(state, { type: 'USE_BOOST', boost: 'SHOW_WHERE' }, ctx);
  assert.equal(where.ok, true);
  state = where.state;
  assert.equal(boostUsedCount(state, 'p1', 'HINT'), 3);
  assert.equal(boostRemaining(state, 'p1', 'HINT'), 0);
  const blocked = applyAction(state, { type: 'USE_BOOST', boost: 'HINT' }, ctx);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'BOOST_CAP_REACHED');
  // The other player still has all their uses.
  assert.equal(boostRemaining(state, 'p2', 'HINT'), BOOST_CAPS.HINT);
});

test('Quick Word and Word Spy caps are enforced per player', () => {
  const ctx = makeContext();
  const state = makeGame();
  const quick = applyAction(state, { type: 'USE_BOOST', boost: 'QUICK_WORD' }, ctx);
  assert.equal(quick.ok, true);
  assert.equal(applyAction(quick.state, { type: 'USE_BOOST', boost: 'QUICK_WORD' }, ctx).ok, false);
  const spy = applyAction(state, { type: 'USE_BOOST', boost: 'WORD_SPY' }, ctx);
  assert.equal(spy.ok, true);
  assert.equal(applyAction(spy.state, { type: 'USE_BOOST', boost: 'WORD_SPY' }, ctx).ok, false);
});

test('Word Spy reveals up to 3 opponent tiles and clears when the turn ends', () => {
  const ctx = makeContext();
  const state = makeGame();
  const opponentRack = state.players[1].rack;
  assert.equal(opponentRack.length, 7);
  const spy = applyAction(state, { type: 'USE_BOOST', boost: 'WORD_SPY' }, ctx);
  assert.equal(spy.ok, true);
  assert.ok(spy.state.spyReveal);
  assert.equal(spy.state.spyReveal!.targetPlayerId, 'p2');
  assert.equal(spy.state.spyReveal!.tiles.length, 3);
  const ids = new Set(opponentRack.map((tile) => tile.id));
  for (const tile of spy.state.spyReveal!.tiles) assert.ok(ids.has(tile.id));
  // Same seed and turn give the same reveal.
  assert.deepEqual(
    pickSpyTiles(state.seed, state.turnNumber, opponentRack).map((tile) => tile.id),
    spy.state.spyReveal!.tiles.map((tile) => tile.id),
  );
  const passed = applyAction(spy.state, { type: 'PASS' }, ctx);
  assert.equal(passed.ok, true);
  assert.equal(passed.state.spyReveal, null);
  assert.equal(passed.state.turnNumber, state.turnNumber + 1);
});

test('Swap a Tile does not end the turn and keeps the bag stream', () => {
  const ctx = makeContext();
  const state = makeGame();
  const player = state.players[0];
  const tileId = player.rack[0].id;
  const swapped = applyAction(state, { type: 'USE_BOOST', boost: 'SWAP_TILE', tileId }, ctx);
  assert.equal(swapped.ok, true);
  const next = swapped.state;
  assert.equal(next.currentPlayerIndex, 0);
  assert.equal(next.turnNumber, state.turnNumber);
  assert.equal(next.consecutiveScorelessTurns, 0);
  assert.equal(next.players[0].rack.length, 7);
  assert.equal(next.players[0].rack.some((tile) => tile.id === tileId), false);
  // The returned tile is still in the bag, and the bag rng moved forward.
  assert.equal(next.bag.some((tile) => tile.id === tileId), true);
  assert.notEqual(next.rngState, state.rngState);
  const second = applyAction(next, { type: 'USE_BOOST', boost: 'SWAP_TILE', tileId: next.players[0].rack[0].id }, ctx);
  assert.equal(second.ok, true);
  const third = applyAction(second.state, { type: 'USE_BOOST', boost: 'SWAP_TILE', tileId: second.state.players[0].rack[0].id }, ctx);
  assert.equal(third.ok, false);
  assert.equal(third.error, 'BOOST_CAP_REACHED');
});

test('Boosts are blocked while tiles are placed and swap is blocked with an empty bag', () => {
  const ctx = makeContext();
  const state = makeGame();
  const tile = state.players[0].rack.find((item) => !item.isBlank)!;
  const placed = applyAction(state, { type: 'PLACE_TILE', tileId: tile.id, row: 8, col: 8 }, ctx);
  assert.equal(placed.ok, true);
  const blocked = applyAction(placed.state, { type: 'USE_BOOST', boost: 'HINT' }, ctx);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'TILES_PLACED');
  const emptyBag = { ...state, bag: [] };
  const noBag = applyAction(emptyBag, { type: 'USE_BOOST', boost: 'SWAP_TILE', tileId: state.players[0].rack[0].id }, ctx);
  assert.equal(noBag.ok, false);
  assert.equal(noBag.error, 'BAG_EMPTY');
});

test('Boost roll is deterministic and separate from the bag rng state', () => {
  const state = makeGame({ seed: 42 });
  assert.equal(boostPick(42, 1, 11, 10), boostPick(42, 1, 11, 10));
  assert.equal(boostPick(42, 1, 11, 10), Math.floor(boostPick(42, 1, 11, 10)));
  const ctx = makeContext();
  const spy = applyAction(state, { type: 'USE_BOOST', boost: 'WORD_SPY' }, ctx);
  assert.equal(spy.ok, true);
  // Word Spy must not change the bag order for later draws.
  assert.equal(spy.state.rngState, state.rngState);
  assert.deepEqual(
    spy.state.bag.map((tile) => tile.id),
    state.bag.map((tile) => tile.id),
  );
});
