// Small Node test for the pure helpers in online-core.ts. Run: node apps/mobile/src/lib/online-core.test.mjs
import assert from 'node:assert/strict';
import {
  OFFLINE_ACTION_COPY,
  appendMove,
  bagCountFromPayload,
  inviteExpiryText,
  inviteShareLink,
  isOnlineGameId,
  isValidInviteCode,
  moveFromServerMove,
  moveRequestFromPending,
  newMoveId,
  normaliseInviteCode,
  onlineErrorCopy,
  onlineGameScoreLine,
  onlineGameTitle,
  onlineStateFromPayload,
  placementsFromPending,
  pushGameLink,
  splitOnlineGames,
  turnBadgeLabel,
} from './online-core.ts';

const hostId = '11111111-1111-4111-8111-111111111111';
const guestId = '22222222-2222-4222-8222-222222222222';
const gameId = '33333333-3333-4333-8333-333333333333';

assert.equal(isOnlineGameId(gameId), true);
assert.equal(isOnlineGameId('local-123'), false);

assert.equal(normaliseInviteCode(' ab-cd ef '), 'ABCDEF');
assert.equal(normaliseInviteCode('abc'), 'ABC');
assert.equal(normaliseInviteCode('ABCDEFGH'), 'ABCDEF');
assert.equal(isValidInviteCode('ABCDEF'), true);
assert.equal(isValidInviteCode('ABCDE2'), true);
assert.equal(isValidInviteCode('ABCDEI'), false);
assert.equal(isValidInviteCode('ABCDE0'), false);
assert.equal(isValidInviteCode('ABC'), false);
assert.equal(isValidInviteCode('abcdef'), false);
assert.equal(inviteShareLink('abcdef', 'https://play.example/'), 'https://play.example/join/ABCDEF');
assert.equal(inviteShareLink('abcdef', null), 'shonawordwars://join/ABCDEF');
const expires = '2027-01-01T00:00:00Z';
assert.equal(inviteExpiryText(expires, Date.parse('2026-12-29T00:00:00Z')), 'Expires in 72 hours');
assert.equal(inviteExpiryText(expires, Date.parse('2026-12-31T22:30:00Z')), 'Expires in 2 hours');
assert.equal(inviteExpiryText(expires, Date.parse('2026-12-31T23:30:00Z')), 'Expires in 30 min');
assert.equal(inviteExpiryText(expires, Date.parse('2027-01-01T00:00:00Z')), 'Expired');
assert.equal(inviteExpiryText('not-a-date'), '');
assert.match(newMoveId(), /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
assert.notEqual(newMoveId(), newMoveId());

const pending = [
  { row: 8, col: 8, token: 's', isBlank: false, tileId: 's#1', placedOnTurn: 1 },
  { row: 8, col: 9, token: 'a', isBlank: true, tileId: 'blank#1', placedOnTurn: 1 },
];
assert.deepEqual(placementsFromPending(pending), [
  { row: 8, col: 8, tile_id: 's#1' },
  { row: 8, col: 9, tile_id: 'blank#1', blank_token: 'a' },
]);
assert.deepEqual(moveRequestFromPending(pending), {
  type: 'play',
  placements: [
    { row: 8, col: 8, tile_id: 's#1' },
    { row: 8, col: 9, tile_id: 'blank#1', blank_token: 'a' },
  ],
});
assert.deepEqual(moveRequestFromPending([], ['s#1', 'u#1']), { type: 'exchange', tile_ids: ['s#1', 'u#1'] });
assert.deepEqual(moveRequestFromPending([], []), { type: 'pass' });

const payload = {
  ok: true,
  game: {
    id: gameId,
    status: 'active',
    host_id: hostId,
    seat_count: 2,
    turn_number: 2,
    current_seat: 2,
    invite_code: 'ABCDEF',
    invite_expires_at: '2027-01-01T00:00:00Z',
    lexicon_version: '0.1.0-draft',
    tileset_version: '0.2.0-draft',
    board: [{ row: 8, col: 8, token: 's', isBlank: false, tileId: 's#1', placedOnTurn: 1 }],
    scoreless_turns: 0,
    bag_count: 90,
    finished_reason: null,
    endgame: null,
  },
  players: [
    { user_id: guestId, seat: 2, display_name: 'Rudo', score: 0 },
    { user_id: hostId, seat: 1, display_name: 'Tendai', score: 14 },
  ],
  my_rack: [{ id: 'm#1', token: 'm', isBlank: false }],
  my_seat: 1,
};

const state = onlineStateFromPayload(payload, hostId);
assert.equal(state.players[0].name, 'Tendai');
assert.equal(state.players[1].name, 'Rudo');
assert.deepEqual(state.players[0].rack.map((tile) => tile.id), ['m#1']);
assert.deepEqual(state.players[1].rack, []);
assert.deepEqual(state.bag, []);
assert.equal(state.currentPlayerIndex, 1);
assert.equal(state.turnNumber, 2);
assert.equal(state.status, 'IN_PROGRESS');
assert.equal(bagCountFromPayload(payload), 90);

const finished = onlineStateFromPayload(
  {
    ...payload,
    game: {
      ...payload.game,
      status: 'finished',
      endgame: { reason: 'RACK_OUT', endedByPlayerId: hostId, breakdown: [], winnerIds: [hostId], penaltiesApplied: true },
    },
  },
  hostId,
);
assert.equal(finished.status, 'FINISHED');
assert.equal(finished.endgame?.reason, 'RACK_OUT');

const playMove = moveFromServerMove(
  {
    move_id: newMoveId(),
    turn_number: 1,
    type: 'play',
    score: 14,
    placements: pending,
    words: [{ text: 'sa', axis: 'H' }],
  },
  hostId,
);
assert.equal(playMove.type, 'PLAY');
assert.equal(playMove.score, 14);
assert.equal(playMove.bingo, false);
assert.equal(moveFromServerMove({ turn_number: 2, type: 'exchange', exchange_count: 2 }, hostId).type, 'EXCHANGE');
assert.equal(moveFromServerMove({ turn_number: 3, type: 'pass' }, hostId).type, 'PASS');
assert.equal(moveFromServerMove({ turn_number: 4, type: 'swap' }, hostId), null);

const log = appendMove(appendMove([], playMove), playMove);
assert.equal(log.length, 1);
assert.equal(appendMove(log, moveFromServerMove({ turn_number: 2, type: 'pass' }, guestId)).length, 2);

assert.equal(onlineErrorCopy('NETWORK'), 'You are offline. Your move is kept and will be sent when you are back online.');
assert.equal(onlineErrorCopy('NOT_IN_LEXICON', 'zzz'), "'zzz' isn't in our word list");
assert.equal(onlineErrorCopy('NOT_YOUR_TURN'), 'Wait for the other player to move.');
assert.equal(onlineErrorCopy('CODE_NOT_FOUND'), 'No game found with that code. Check the code and try again.');
assert.equal(onlineErrorCopy('GAME_FULL'), 'This game is full.');
assert.equal(onlineErrorCopy('INVITE_EXPIRED'), 'This invite has expired.');
assert.equal(onlineErrorCopy('INVITE_CANCELLED'), 'The host cancelled this game.');
assert.equal(onlineErrorCopy('RATE_LIMITED'), 'Too many tries. Wait 15 minutes, then try again.');
assert.equal(onlineErrorCopy('NOT_HOST'), 'Only the host can do that.');
assert.equal(OFFLINE_ACTION_COPY, 'You are offline. Check your connection and try again.');

assert.equal(pushGameLink(gameId), `shonawordwars://game?gameId=${gameId}`);

const summary = (overrides = {}) => ({
  id: gameId,
  status: 'active',
  seat_count: 2,
  turn_number: 3,
  current_seat: 1,
  my_seat: 1,
  my_turn: true,
  invite_code: null,
  invite_expires_at: null,
  last_move_at: '2026-12-31T10:00:00Z',
  created_at: '2026-12-31T09:00:00Z',
  players: [
    { seat: 2, display_name: 'Rudo', score: 8 },
    { seat: 1, display_name: 'Tendai', score: 14 },
  ],
  ...overrides,
});

assert.equal(onlineGameTitle(summary()), 'Tendai vs Rudo');
assert.equal(onlineGameScoreLine(summary()), 'Tendai 14 · Rudo 8');
assert.equal(onlineGameTitle(summary({ players: [] })), 'Online game');
assert.equal(turnBadgeLabel(summary()), 'Your turn');
assert.equal(turnBadgeLabel(summary({ my_turn: false })), 'Waiting');
assert.equal(turnBadgeLabel(summary({ status: 'lobby', my_turn: false })), 'Lobby');
assert.equal(turnBadgeLabel(summary({ status: 'finished', my_turn: false })), 'Ended');

const sections = splitOnlineGames([
  summary({ id: 'your-turn' }),
  summary({ id: 'waiting', my_turn: false, current_seat: 2 }),
  summary({ id: 'lobby', status: 'lobby', my_turn: false }),
  summary({ id: 'finished', status: 'finished', my_turn: false }),
  summary({ id: 'cancelled', status: 'cancelled', my_turn: false }),
]);
assert.deepEqual(sections.yourTurn.map((game) => game.id), ['your-turn']);
assert.deepEqual(sections.waiting.map((game) => game.id), ['waiting']);
assert.deepEqual(sections.lobbies.map((game) => game.id), ['lobby']);
assert.equal(onlineErrorCopy('BAD_TOKEN'), 'This phone cannot get turn notices.');
assert.equal(onlineErrorCopy('BAD_PLATFORM'), 'Turn notices are only for phones.');
assert.equal(onlineErrorCopy('FORFEITED'), 'You have forfeited this game.');
assert.equal(onlineErrorCopy('MOVE_RATE_LIMITED'), 'Too many moves at once. Wait a minute, then try again.');

// A deleted player keeps the seat with a stable stand-in id.
const withDeleted = onlineStateFromPayload(
  {
    ...payload,
    players: [
      { user_id: null, seat: 2, display_name: 'Deleted player', score: 8, forfeited_at: '2026-12-31T12:00:00Z' },
      { user_id: hostId, seat: 1, display_name: 'Tendai', score: 14 },
    ],
    game: { ...payload.game, current_seat: 1 },
  },
  hostId,
);
assert.equal(withDeleted.players[1].id, 'deleted-seat-2');
assert.equal(withDeleted.players[1].name, 'Deleted player');
assert.equal(withDeleted.players[1].score, 8);
assert.equal(withDeleted.currentPlayerIndex, 0);

console.log('online-core checks passed');
