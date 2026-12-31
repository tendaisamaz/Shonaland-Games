// Node checks for the shared "Your turn" push helper (online play Phase 5).
// No database and no network: fetch is replaced by a small fake.

import assert from 'node:assert/strict';
import {
  EXPO_PUSH_URL,
  TURN_PUSH_BODY,
  TURN_PUSH_TITLE,
  buildTurnPush,
  expoMessagesFor,
  pushDeepLink,
  sendExpoPush,
} from '../functions/_shared/turn-push.ts';

const gameId = '33333333-3333-4333-8333-333333333333';

assert.equal(pushDeepLink(gameId), `shonawordwars://game?gameId=${gameId}`);
assert.deepEqual(buildTurnPush(gameId), {
  title: TURN_PUSH_TITLE,
  body: TURN_PUSH_BODY,
  data: { gameId, url: `shonawordwars://game?gameId=${gameId}` },
});

const tokenA = 'ExponentPushToken[aaa111]';
const tokenB = 'ExponentPushToken[bbb222]';
const messages = expoMessagesFor([tokenA, tokenA, tokenB, ''], gameId);
assert.equal(messages.length, 2, 'duplicate and empty tokens are skipped');
assert.deepEqual(messages[0], {
  to: tokenA,
  sound: 'default',
  title: TURN_PUSH_TITLE,
  body: TURN_PUSH_BODY,
  data: { gameId, url: `shonawordwars://game?gameId=${gameId}` },
});
assert.equal(messages[1].to, tokenB);

// Empty list sends nothing.
assert.deepEqual(await sendExpoPush([], async () => assert.fail('must not fetch')), {
  sent: 0,
  invalidTokens: [],
  failed: false,
});

// Accepted and rejected tickets: only DeviceNotRegistered tokens are removed.
const seen = [];
const fakeFetch = async (url, init) => {
  seen.push({ url, init });
  return {
    ok: true,
    async json() {
      return {
        data: [
          { status: 'ok', id: 'ticket-1' },
          { status: 'error', details: { error: 'DeviceNotRegistered' } },
        ],
      };
    },
  };
};
const result = await sendExpoPush(messages, fakeFetch);
assert.equal(seen.length, 1);
assert.equal(seen[0].url, EXPO_PUSH_URL);
assert.equal(seen[0].init.method, 'POST');
assert.equal(seen[0].init.headers['Content-Type'], 'application/json');
assert.equal(JSON.parse(seen[0].init.body).length, 2);
assert.deepEqual(result, { sent: 1, invalidTokens: [tokenB], failed: false });

// Expo service errors and network failures never throw.
const badStatus = await sendExpoPush(messages, async () => ({ ok: false, async json() { return {}; } }));
assert.deepEqual(badStatus, { sent: 0, invalidTokens: [], failed: true });
const thrown = await sendExpoPush(messages, async () => {
  throw new Error('offline');
});
assert.deepEqual(thrown, { sent: 0, invalidTokens: [], failed: true });

console.log('push notice checks passed');
