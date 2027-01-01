import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../../../packages/engine/src/economy.ts';
import {
  boostPrice,
  chargeBoost,
  chargeQuickWordOnReveal,
  defaultWallet,
  grantAdReward,
  grantDailyGameReward,
  grantLearningReward,
  hasFreeTrial,
  markNgodaIntroSeen,
  migrateWallet,
  spendNgoda,
  totalNgoda,
  type WalletState,
} from '../src/lib/wallet-core.ts';

const DAY1 = new Date(2027, 0, 1, 12, 0, 0).getTime();
const DAY1_LATER = new Date(2027, 0, 1, 23, 0, 0).getTime();
const DAY2 = new Date(2027, 0, 2, 8, 0, 0).getTime();

function walletWith(patch: Partial<WalletState>): WalletState {
  return { ...defaultWallet(), ...patch };
}

test('migration keeps the old token balance and used free tries', () => {
  const old = {
    tokens: 12,
    lastDailyDate: '2026-12-31',
    learningDate: '2026-12-31',
    learningGrantedToday: 3,
    learningProgress: 4,
    freeTrialsUsed: ['HINT', 'QUICK_WORD'],
  };
  const migrated = migrateWallet(old);
  assert.equal(migrated.earned, 12);
  assert.equal(migrated.bought, 0);
  assert.equal(totalNgoda(migrated), 12);
  assert.deepEqual(migrated.freeTrialsUsed, ['HINT', 'QUICK_WORD']);
  assert.equal(migrated.lastDailyDate, '2026-12-31');
  // The old learning limit of 3 a day is clamped to the new limit of 1.
  assert.equal(migrated.learningGrantedToday, ECONOMY.learningMaxPerDay);
  assert.equal(migrated.ngodaIntroSeen, false);
});

test('migration clamps bad values and keeps new shape values', () => {
  assert.equal(migrateWallet({ tokens: 999 }).earned, ECONOMY.earnedCap);
  assert.equal(migrateWallet({ tokens: -5 }).earned, 0);
  assert.equal(migrateWallet(null).earned, ECONOMY.welcomeGift);
  assert.deepEqual(migrateWallet({ tokens: 4 }).freeTrialsUsed, []);
  const kept = migrateWallet({ earned: 7, bought: 40, freeTrialsUsed: ['HINT', 'HINT', 'SHOW_WHERE', 'BOGUS'] });
  assert.equal(kept.earned, 7);
  assert.equal(kept.bought, 40);
  // Only real free-try boosts count, with no repeats. Show where has no free try.
  assert.deepEqual(kept.freeTrialsUsed, ['HINT']);
});

test('earned Ngoda is capped at 30 and bought Ngoda is never capped', () => {
  assert.equal(ECONOMY.earnedCap, 30);
  const nearCap = walletWith({ earned: 29, bought: 0 });
  assert.equal(grantDailyGameReward(nearCap, DAY1).wallet.earned, 30);
  assert.equal(grantDailyGameReward(walletWith({ earned: 30 }), DAY1).granted, 0);

  const richBought = walletWith({ earned: 30, bought: 100 });
  // Grants do not touch the bought balance and cannot push earned past the cap.
  const afterGrant = grantAdReward(richBought, DAY1, true);
  assert.equal(afterGrant.granted, 0);
  assert.equal(afterGrant.wallet.earned, 30);
  assert.equal(afterGrant.wallet.bought, 100);
  assert.equal(totalNgoda(afterGrant.wallet), 130);
  // Spending works with the full balance.
  const spent = spendNgoda(richBought, 4);
  assert.ok(spent);
  assert.equal(totalNgoda(spent), 126);
});

test('spending uses earned Ngoda first, then bought Ngoda', () => {
  const wallet = walletWith({ earned: 3, bought: 10 });
  const spent = spendNgoda(wallet, 5);
  assert.ok(spent);
  assert.equal(spent.earned, 0);
  assert.equal(spent.bought, 8);
  assert.equal(spendNgoda(wallet, 14), null);
  assert.equal(totalNgoda(wallet), 13);
});

test('daily game reward is once a day and resets on the next day', () => {
  const start = walletWith({ earned: 0 });
  const first = grantDailyGameReward(start, DAY1);
  assert.equal(first.granted, 1);
  assert.equal(first.wallet.earned, 1);
  const sameDay = grantDailyGameReward(first.wallet, DAY1_LATER);
  assert.equal(sameDay.granted, 0);
  assert.equal(sameDay.wallet.earned, 1);
  const nextDay = grantDailyGameReward(sameDay.wallet, DAY2);
  assert.equal(nextDay.granted, 1);
  assert.equal(nextDay.wallet.earned, 2);
  // At the cap the day is still marked, so the reward does not come back later that day.
  const atCap = grantDailyGameReward(walletWith({ earned: 30 }), DAY1);
  assert.equal(atCap.granted, 0);
  assert.equal(atCap.wallet.lastDailyDate, '2027-01-01');
});

test('learning reward: 10 new words give 1 Ngoda, at most 1 a day', () => {
  let wallet = walletWith({ earned: 0 });
  // 9 words: nothing yet, progress is kept.
  wallet = grantLearningReward(wallet, 9, DAY1).wallet;
  assert.equal(wallet.earned, 0);
  assert.equal(wallet.learningProgress, 9);
  // The 10th word gives 1 Ngoda.
  const tenth = grantLearningReward(wallet, 1, DAY1);
  assert.equal(tenth.granted, 1);
  assert.equal(tenth.wallet.earned, 1);
  assert.equal(tenth.wallet.learningProgress, 0);
  // Another 10 words on the same day give nothing (daily limit is 1).
  const more = grantLearningReward(tenth.wallet, 10, DAY1_LATER);
  assert.equal(more.granted, 0);
  assert.equal(more.wallet.earned, 1);
  // Small progress is clamped below 10 so it cannot be saved up forever.
  assert.ok(more.wallet.learningProgress <= ECONOMY.learningWordsPerReward - 1);
  // Next day: 10 new words give 1 Ngoda again.
  const nextDay = grantLearningReward({ ...more.wallet, learningProgress: 0 }, 10, DAY2);
  assert.equal(nextDay.granted, 1);
  assert.equal(nextDay.wallet.earned, 2);
});

test('learning reward stops at the earned cap', () => {
  const atCap = grantLearningReward(walletWith({ earned: 30 }), 10, DAY1);
  assert.equal(atCap.granted, 0);
  assert.equal(atCap.wallet.earned, 30);
  const oneBelow = grantLearningReward(walletWith({ earned: 29 }), 10, DAY1);
  assert.equal(oneBelow.granted, 1);
  assert.equal(oneBelow.wallet.earned, 30);
});

test('ad rewards: off by default, 1 per video up to 10 a day when on', () => {
  assert.equal(ECONOMY.ads.enabled, false);
  const off = grantAdReward(walletWith({ earned: 0 }), DAY1);
  assert.equal(off.granted, 0);
  assert.equal(off.wallet.earned, 0);

  let wallet = walletWith({ earned: 0 });
  for (let i = 0; i < 10; i += 1) {
    const result = grantAdReward(wallet, DAY1, true);
    assert.equal(result.granted, 1);
    wallet = result.wallet;
  }
  assert.equal(wallet.earned, 10);
  // 11th video on the same day gives nothing.
  assert.equal(grantAdReward(wallet, DAY1_LATER, true).granted, 0);
  // Next day works again.
  assert.equal(grantAdReward(wallet, DAY2, true).granted, 1);

  // Ads stop at the earned cap.
  const capped = grantAdReward(walletWith({ earned: 30 }), DAY1, true);
  assert.equal(capped.granted, 0);
  assert.equal(capped.wallet.earned, 30);
});

test('boost costs match the price list', () => {
  assert.equal(boostPrice('HINT'), 1);
  assert.equal(boostPrice('SHOW_WHERE'), 2);
  assert.equal(boostPrice('WORD_SPY'), 2);
  assert.equal(boostPrice('SWAP_TILE'), 2);
  assert.equal(boostPrice('QUICK_WORD'), 4);
});

test('free tries: one each for Hint, Quick Word, Word Spy and Swap a Tile; none for Show where', () => {
  assert.deepEqual([...ECONOMY.freeTrialBoosts], ['HINT', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE']);
  for (const boost of ['HINT', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'] as const) {
    const start = walletWith({ earned: 0 });
    assert.equal(hasFreeTrial(start, boost), true);
    const after = chargeBoost(start, boost, 'free');
    assert.ok(after);
    assert.equal(after.earned, 0);
    assert.equal(hasFreeTrial(after, boost), false);
    // The free try works once only.
    assert.equal(chargeBoost(after, boost, 'free'), null);
  }
  // Show where has no free try.
  const start = walletWith({ earned: 5 });
  assert.equal(hasFreeTrial(start, 'SHOW_WHERE'), false);
  assert.equal(chargeBoost(start, 'SHOW_WHERE', 'free'), null);
  const paid = chargeBoost(start, 'SHOW_WHERE', 'ngoda');
  assert.ok(paid);
  assert.equal(paid.earned, 3);
});

test('paying with Ngoda charges the right price, free tries do not change the balance', () => {
  const wallet = walletWith({ earned: 6 });
  const hint = chargeBoost(wallet, 'HINT', 'ngoda');
  assert.ok(hint);
  assert.equal(hint.earned, 5);
  const spy = chargeBoost(hint, 'WORD_SPY', 'ngoda');
  assert.ok(spy);
  assert.equal(spy.earned, 3);
  const swap = chargeBoost(spy, 'SWAP_TILE', 'ngoda');
  assert.ok(swap);
  assert.equal(swap.earned, 1);
  // Quick Word costs 4: not enough with 1 Ngoda, and nothing is charged.
  assert.equal(chargeBoost(swap, 'QUICK_WORD', 'ngoda'), null);
  assert.equal(swap.earned, 1);
});

test('Quick Word charges when the word is shown, even if the player presses "Don\'t play"', () => {
  // With Ngoda: the 4 Ngoda is gone at reveal. Pressing "Don't play" does not add a charge or a refund.
  const wallet = walletWith({ earned: 10, freeTrialsUsed: ['QUICK_WORD'] });
  const revealed = chargeQuickWordOnReveal(wallet, 'ngoda');
  assert.ok(revealed);
  assert.equal(revealed.earned, 6);
  // The reveal result is saved as the wallet. A later "Don't play" leaves the wallet as it is.
  assert.equal(totalNgoda(revealed), 6);
  assert.equal(revealed.freeTrialsUsed.includes('QUICK_WORD'), true);

  // With the free try: it is used at reveal and cannot be used a second time.
  const fresh = walletWith({ earned: 10 });
  const freeReveal = chargeQuickWordOnReveal(fresh, 'free');
  assert.ok(freeReveal);
  assert.equal(freeReveal.earned, 10);
  assert.equal(hasFreeTrial(freeReveal, 'QUICK_WORD'), false);
  assert.equal(chargeQuickWordOnReveal(freeReveal, 'free'), null);

  // No word found means nothing is charged: the wallet is not changed until a word is found.
  const poor = walletWith({ earned: 3, freeTrialsUsed: ['QUICK_WORD'] });
  assert.equal(chargeQuickWordOnReveal(poor, 'ngoda'), null);
  assert.equal(totalNgoda(poor), 3);
});

test('the one-time Ngoda intro flag is set once', () => {
  const start = defaultWallet();
  assert.equal(start.ngodaIntroSeen, false);
  const seen = markNgodaIntroSeen(start);
  assert.equal(seen.ngodaIntroSeen, true);
  assert.equal(markNgodaIntroSeen(seen), seen);
  assert.equal(migrateWallet({ earned: 5, ngodaIntroSeen: true }).ngodaIntroSeen, true);
});
