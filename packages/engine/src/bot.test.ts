import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LexiconIndex } from '../../core/src/lexicon.ts';
import { validatePlacement } from '../../core/src/validate.ts';
import type { Tile } from '../../core/src/tileset.ts';
import { applyAction } from './turn.ts';
import { createGame, type GameAction, type GameState } from './state.ts';
import {
  TEST_LEXICON,
  TEST_TILESET,
  makeContext,
  makeGame,
  rackTile,
} from './test-utils.ts';
import {
  buildTrieFromWords,
  chooseBotAction,
  chooseBotMove,
  enumeratePlays,
  type BotMove,
} from './bot.ts';

function replayMove(state: GameState, move: BotMove, ctx = makeContext()): GameState {
  let next = state;
  for (const placement of move.placements) {
    const action: GameAction = {
      type: 'PLACE_TILE',
      tileId: placement.tileId,
      row: placement.row,
      col: placement.col,
      blankToken: placement.blankToken,
    };
    const placed = applyAction(next, action, ctx);
    assert.equal(placed.ok, true, `PLACE_TILE failed: ${placed.error}`);
    next = placed.state;
  }
  const submitted = applyAction(next, { type: 'SUBMIT' }, ctx);
  assert.equal(submitted.ok, true, `SUBMIT failed: ${submitted.error}`);
  assert.equal(submitted.state.pending.length, 0);
  return submitted.state;
}

test('buildTrieFromWords indexes token-level words and skips unplayable entries', () => {
  const trie = buildTrieFromWords(['gore', 'ogre', 'chikoro', 'xq']);
  assert.equal(trie.wordCount, 3);
  assert.equal(trie.maxWordLength, 6);
  const g = trie.root.children.get('g');
  assert.ok(g);
  assert.equal(g!.children.get('o')?.children.get('r')?.children.get('e')?.word?.display, 'gore');
  assert.ok(trie.root.children.get('ch')?.children.get('i'));
});

test('enumeratePlays finds legal first moves on an empty board and every move applies', () => {
  const ctx = makeContext();
  const state = makeGame({ seed: 42 });
  const trie = buildTrieFromWords(['go', 'gore', 'ogre', 'or', 're']);
  const rack = state.players[0].rack;
  const moves = enumeratePlays(state, rack, ctx, trie);
  assert.ok(moves.length > 0, 'expected at least one move');
  assert.equal(moves[0].score >= moves[moves.length - 1].score, true, 'sorted by score');
  for (const move of moves.slice(0, 8)) {
    assert.ok(move.placements.some((placement) => placement.row === 8 && placement.col === 8), 'first move covers centre');
    const placed = move.placements.map((placement) => ({
      row: placement.row,
      col: placement.col,
      token: placement.blankToken ?? rack.find((tile) => tile.id === placement.tileId)?.token ?? '',
      isBlank: placement.blankToken !== undefined,
      tileId: placement.tileId,
      placedOnTurn: state.turnNumber,
    }));
    const validation = validatePlacement(placed, state.board, ctx.lexicon);
    assert.equal(validation.valid, true, `move failed validatePlacement: ${JSON.stringify(validation)}`);
    replayMove(state, move);
  }
});

test('enumeratePlays handles single-tile extension and cross-words on a populated board', () => {
  const words = ['go', 'gor', 'gore', 'og', 'ogre', 'ore', 're', 'eg'];
  const ctx = makeContext(new LexiconIndex(words.map((display) => ({ display }))));
  const base = makeGame({ seed: 5 });
  const state: GameState = {
    ...base,
    board: [
      { row: 8, col: 8, token: 'g', isBlank: false, tileId: 'b-g', placedOnTurn: 1 },
      { row: 8, col: 9, token: 'o', isBlank: false, tileId: 'b-o', placedOnTurn: 1 },
    ],
    players: [
      { ...base.players[0], rack: [rackTile('r', 'r1'), rackTile('e', 'e1'), rackTile('g', 'g2')] },
      base.players[1],
    ],
  };
  const trie = buildTrieFromWords(words);
  const moves = enumeratePlays(state, state.players[0].rack, ctx, trie);
  assert.ok(moves.length > 0);
  const gor = moves.find((move) => move.mainWord === 'gor' && move.placements.length === 1);
  assert.ok(gor, 'single-tile extensions are generated');
  replayMove(state, gor!, ctx);
  const gore = moves.find((move) => move.mainWord === 'gore' && move.placements.length === 2);
  assert.ok(gore, 'multi-tile horizontal extensions are generated');
  replayMove(state, gore!, ctx);
  for (const move of moves) {
    const placed = move.placements.map((placement) => ({
      row: placement.row,
      col: placement.col,
      token: placement.blankToken ?? state.players[0].rack.find((tile) => tile.id === placement.tileId)?.token ?? '',
      isBlank: placement.blankToken !== undefined,
      tileId: placement.tileId,
      placedOnTurn: state.turnNumber,
    }));
    assert.equal(validatePlacement(placed, state.board, ctx.lexicon).valid, true);
  }
});

test('enumeratePlays uses a blank over trie branches and records blankToken', () => {
  const ctx = makeContext();
  const base = makeGame({ seed: 9 });
  const blank: Tile = { id: 'blank#1', token: null, isBlank: true };
  const rack = [blank, rackTile('g', 'g1')];
  const state: GameState = { ...base, players: [{ ...base.players[0], rack }, base.players[1]] };
  const trie = buildTrieFromWords(['go', 'og', 'gore']);
  const moves = enumeratePlays(state, rack, ctx, trie);
  assert.ok(moves.length > 0);
  assert.ok(moves.some((move) => move.placements.some((placement) => placement.tileId === 'blank#1' && placement.blankToken)));
  for (const move of moves) {
    replayMove(state, move);
  }
});

test('chooseBotMove respects Easy pass chance, Medium frequency pool and Hard greedy', () => {
  const ctx = makeContext();
  const base = makeGame({ seed: 42 });
  const state = base;
  const rack = state.players[0].rack;
  const move = (score: number, rank: number | null, word: string): BotMove => ({
    placements: [{ tileId: rack[0].id, row: 8, col: 8 }],
    score,
    words: [{ text: word, axis: 'H' }],
    mainWord: word,
    mainTokenKey: word,
    frequencyRank: rank,
  });
  const candidates = [
    move(20, 5000, 'rare'),
    move(15, 1, 'common'),
    move(10, 20, 'mid'),
    move(8, 30, 'mid2'),
    move(6, 40, 'mid3'),
    move(4, 50, 'mid4'),
  ];

  assert.equal(chooseBotMove(candidates, 'easy', () => 0.1), null, '20% pass chance');
  const easy = chooseBotMove(candidates, 'easy', () => 0.5);
  assert.ok(easy);
  assert.ok(candidates.slice(0, 5).includes(easy!));

  const medium = chooseBotMove(candidates, 'medium');
  assert.ok(medium);
  assert.notEqual(medium!.mainWord, 'rare', 'Medium chooses from the top 30% by frequency rank');

  const hard = chooseBotMove(candidates, 'hard');
  assert.equal(hard?.mainWord, 'rare', 'Hard takes the highest score');

  assert.equal(chooseBotMove([], 'hard'), null);
});

test('chooseBotAction returns a legal PLAY, or EXCHANGE/PASS when no move exists', () => {
  const ctx = makeContext();
  const trie = buildTrieFromWords(['go', 'gore', 'ogre', 'or', 're']);
  const state = makeGame({ seed: 42 });
  const rack = state.players[0].rack;
  const plan = chooseBotAction(state, rack, ctx, trie, 'hard');
  assert.equal(plan.type, 'PLAY');
  if (plan.type === 'PLAY') {
    replayMove(state, plan.move);
  }

  const noWordsCtx = makeContext(new LexiconIndex([{ display: 'gore' }]));
  const smallRack = [rackTile('r', 'r1'), rackTile('e', 'e1')];
  const blocked: GameState = { ...state, players: [{ ...state.players[0], rack: smallRack }, state.players[1]] };
  const exchange = chooseBotAction(blocked, smallRack, noWordsCtx, buildTrieFromWords(['gore']), 'hard');
  assert.equal(exchange.type, 'EXCHANGE', 'no move and full bag leads to an exchange');
  if (exchange.type === 'EXCHANGE') {
    assert.equal(exchange.tileIds.length, 2);
    const applied = applyAction(blocked, { type: 'EXCHANGE', tileIds: exchange.tileIds }, noWordsCtx);
    assert.equal(applied.ok, true, applied.error);
  }

  const emptyBag: GameState = { ...blocked, bag: blocked.bag.slice(0, 2) };
  const passed = chooseBotAction(emptyBag, smallRack, noWordsCtx, buildTrieFromWords(['gore']), 'hard');
  assert.equal(passed.type, 'PASS', 'small bag with no move leads to a pass');
  const appliedPass = applyAction(emptyBag, { type: 'PASS' }, noWordsCtx);
  assert.equal(appliedPass.ok, true, appliedPass.error);

  const easyPass = chooseBotAction(state, rack, ctx, trie, 'easy', { random: () => 0 });
  assert.equal(easyPass.type, 'PASS', 'Easy 20% roll passes instead of exchanging when moves exist');
});

test('enumeratePlays returns legal moves from varied seeded states within a time cap', () => {
  const ctx = makeContext();
  const words = ['go', 'gore', 'ogre', 'or', 're', 'eg', 'og'];
  const trie = buildTrieFromWords(words);
  for (let seed = 1; seed <= 20; seed++) {
    let state = makeGame({ seed, gameId: `bot-${seed}` });
    const start = Date.now();
    const moves = enumeratePlays(state, state.players[0].rack, ctx, trie, { maxMs: 150 });
    assert.ok(Date.now() - start < 1000, `seed ${seed} respects the time cap roughly`);
    assert.ok(moves.length > 0, `seed ${seed} has a first move with the test lexicon`);
    replayMove(state, moves[0]);

    // Add a board then check moves again on the next turn.
    state = replayMove(state, moves[0]);
    const secondMoves = enumeratePlays(state, state.players[state.currentPlayerIndex].rack, ctx, trie, { maxMs: 150 });
    for (const move of secondMoves.slice(0, 4)) {
      replayMove(state, move);
    }
  }
});

test('real draft lexicon: bot finds a move on seeded first racks under 500 ms', async () => {
  const { readFileSync } = await import('node:fs');
  const words = JSON.parse(readFileSync(new URL('../../../apps/mobile/src/data/lexicon-words.json', import.meta.url), 'utf8')) as string[];
  const tileset = JSON.parse(readFileSync(new URL('../../../apps/mobile/src/data/tileset.json', import.meta.url), 'utf8'));
  const lexicon = new LexiconIndex(words.map((display) => ({ display })));
  const ctx = { lexicon, tileSet: tileset };
  const trie = buildTrieFromWords(words);
  let found = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const state = createGame(
      {
        gameId: `real-${seed}`,
        seed,
        players: [
          { id: 'p1', name: 'One' },
          { id: 'p2', name: 'Two' },
        ],
        lexiconVersion: '0.1.0-draft',
        tileSetVersion: tileset.version,
      },
      tileset,
    );
    const start = Date.now();
    const moves = enumeratePlays(state, state.players[0].rack, ctx, trie, { maxMs: 500 });
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 1500, `seed ${seed} took ${elapsed} ms`);
    if (moves.length > 0) {
      found += 1;
      replayMove(state, moves[0], ctx);
      assert.ok(moves[0].placements.length > 0);
    }
  }
  assert.ok(found >= 5, `expected playable first racks in most seeds, found ${found}/10`);
});
