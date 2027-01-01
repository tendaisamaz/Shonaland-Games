// Pure wallet rules for Ngoda (diamonds): migration, earning limits, caps, costs and free tries.
// This file has no React Native imports so tests can run it with node --test.

import { ECONOMY, boostCost, hasFreeTrialOption, type BoostType, type TrialBoost } from '../../../../packages/engine/src/economy.ts';

export type { BoostType, TrialBoost };

export interface WalletState {
  /** Ngoda earned from gifts, games, words and ads. Capped at ECONOMY.earnedCap. */
  earned: number;
  /** Ngoda bought with money. Kept separate and never capped. Purchases are not built yet. */
  bought: number;
  /** Day key of the last daily game reward. */
  lastDailyDate: string | null;
  /** Day key of the learning reward counters. */
  learningDate: string | null;
  learningGrantedToday: number;
  /** New words counted since the last learning reward. */
  learningProgress: number;
  /** Day key of the ad reward counters. */
  adsDate: string | null;
  adsGrantedToday: number;
  /** Boost types whose one free try has been used. */
  freeTrialsUsed: TrialBoost[];
  /** True after the app showed the name "Ngoda (diamonds)" once. */
  ngodaIntroSeen: boolean;
}

/** Old wallet save shape. It stored one balance as `tokens`. */
interface LegacyWallet {
  tokens?: number;
  earned?: number;
  bought?: number;
  lastDailyDate?: string | null;
  learningDate?: string | null;
  learningGrantedToday?: number;
  learningProgress?: number;
  adsDate?: string | null;
  adsGrantedToday?: number;
  freeTrialsUsed?: unknown;
  ngodaIntroSeen?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wholeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Local day key, for example 2027-01-01. */
export function dayKey(now: number): string {
  const date = new Date(now);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A new wallet: welcome gift, no bought Ngoda, all free tries open. */
export function defaultWallet(): WalletState {
  return {
    earned: ECONOMY.welcomeGift,
    bought: 0,
    lastDailyDate: null,
    learningDate: null,
    learningGrantedToday: 0,
    learningProgress: 0,
    adsDate: null,
    adsGrantedToday: 0,
    freeTrialsUsed: [],
    ngodaIntroSeen: false,
  };
}

/**
 * Turn any saved wallet into the current shape.
 * Old saves used one `tokens` balance. That balance becomes `earned`.
 * Used free tries are kept. Bad values are clamped so balances are never lost.
 */
export function migrateWallet(input: unknown): WalletState {
  const base = defaultWallet();
  if (!input || typeof input !== 'object') return base;
  const raw = input as LegacyWallet;
  // New shape uses `earned`. Old shape used `tokens`.
  const earnedValue = raw.earned !== undefined ? raw.earned : raw.tokens;
  const earned = clamp(wholeNumber(earnedValue, base.earned), 0, ECONOMY.earnedCap);
  const bought = Math.max(0, wholeNumber(raw.bought, 0));
  const usedTrials = Array.isArray(raw.freeTrialsUsed)
    ? raw.freeTrialsUsed.filter(
        (boost, index, list): boost is TrialBoost =>
          hasFreeTrialOption(boost as BoostType) && list.indexOf(boost) === index,
      )
    : [];
  return {
    earned,
    bought,
    lastDailyDate: textOrNull(raw.lastDailyDate),
    learningDate: textOrNull(raw.learningDate),
    learningGrantedToday: clamp(wholeNumber(raw.learningGrantedToday, 0), 0, ECONOMY.learningMaxPerDay),
    learningProgress: clamp(wholeNumber(raw.learningProgress, 0), 0, ECONOMY.learningWordsPerReward - 1),
    adsDate: textOrNull(raw.adsDate),
    adsGrantedToday: clamp(wholeNumber(raw.adsGrantedToday, 0), 0, ECONOMY.ads.maxPerDay),
    freeTrialsUsed: usedTrials,
    ngodaIntroSeen: raw.ngodaIntroSeen === true,
  };
}

/** Total Ngoda the user can spend: earned plus bought. */
export function totalNgoda(wallet: WalletState): number {
  return wallet.earned + wallet.bought;
}

/** True when the user can pay this cost. */
export function canAfford(wallet: WalletState, cost: number): boolean {
  return totalNgoda(wallet) >= cost;
}

/** Spend Ngoda. Earned Ngoda is used first, then bought Ngoda. Returns null if the balance is too low. */
export function spendNgoda(wallet: WalletState, cost: number): WalletState | null {
  const amount = Math.max(0, Math.round(cost));
  if (!canAfford(wallet, amount)) return null;
  const fromEarned = Math.min(wallet.earned, amount);
  return {
    ...wallet,
    earned: wallet.earned - fromEarned,
    bought: wallet.bought - (amount - fromEarned),
  };
}

/** True when the user has not used the free try of this boost yet. */
export function hasFreeTrial(wallet: WalletState | null, boost: BoostType): boolean {
  if (!hasFreeTrialOption(boost)) return false;
  return !(wallet?.freeTrialsUsed ?? []).includes(boost);
}

/** Cost of one use of a boost in Ngoda. */
export function boostPrice(boost: BoostType): number {
  return boostCost(boost);
}

/**
 * Pay for one boost. `source` is the free try or Ngoda.
 * Returns the new wallet, or null when the free try is used up or the balance is too low.
 */
export function chargeBoost(wallet: WalletState, boost: BoostType, source: 'free' | 'ngoda'): WalletState | null {
  if (source === 'free') {
    if (!hasFreeTrial(wallet, boost)) return null;
    return { ...wallet, freeTrialsUsed: [...wallet.freeTrialsUsed, boost as TrialBoost] };
  }
  return spendNgoda(wallet, boostPrice(boost));
}

/**
 * Quick Word pays as soon as the word is shown, even if the player presses "Don't play".
 * Call this once per reveal. It returns null when there is no free try left or not enough Ngoda,
 * so nothing is charged when no word can be shown.
 */
export function chargeQuickWordOnReveal(wallet: WalletState, source: 'free' | 'ngoda'): WalletState | null {
  return chargeBoost(wallet, 'QUICK_WORD', source);
}

/** Add the daily game reward. The first finished game of the day (practice or online) gives 1 Ngoda. */
export function grantDailyGameReward(wallet: WalletState, now: number): { wallet: WalletState; granted: number } {
  const today = dayKey(now);
  if (wallet.lastDailyDate === today) return { wallet, granted: 0 };
  if (wallet.earned >= ECONOMY.earnedCap) {
    return { wallet: { ...wallet, lastDailyDate: today }, granted: 0 };
  }
  const granted = Math.min(ECONOMY.dailyGameReward, ECONOMY.earnedCap - wallet.earned);
  return {
    wallet: { ...wallet, earned: wallet.earned + granted, lastDailyDate: today },
    granted,
  };
}

/** Add new words to the learning count. 10 new words give 1 Ngoda, up to 1 time a day. */
export function grantLearningReward(
  wallet: WalletState,
  words: number,
  now: number,
): { wallet: WalletState; granted: number } {
  if (words <= 0) return { wallet, granted: 0 };
  const today = dayKey(now);
  const sameDay = wallet.learningDate === today;
  const grantedToday = sameDay ? wallet.learningGrantedToday : 0;
  const progress = (sameDay ? wallet.learningProgress : 0) + words;
  const possible = Math.floor(progress / ECONOMY.learningWordsPerReward);
  const allowed = Math.max(
    0,
    Math.min(possible, ECONOMY.learningMaxPerDay - grantedToday, ECONOMY.earnedCap - wallet.earned),
  );
  const remainder = clamp(progress - allowed * ECONOMY.learningWordsPerReward, 0, ECONOMY.learningWordsPerReward - 1);
  return {
    wallet: {
      ...wallet,
      earned: wallet.earned + allowed,
      learningDate: today,
      learningGrantedToday: grantedToday + allowed,
      learningProgress: remainder,
    },
    granted: allowed,
  };
}

/**
 * Add the reward for one finished rewarded video. 1 Ngoda per video, up to 10 a day.
 * Ads are not live yet: `enabled` comes from ECONOMY.ads.enabled (false).
 */
export function grantAdReward(
  wallet: WalletState,
  now: number,
  enabled: boolean = ECONOMY.ads.enabled,
): { wallet: WalletState; granted: number } {
  if (!enabled) return { wallet, granted: 0 };
  const today = dayKey(now);
  const sameDay = wallet.adsDate === today;
  const grantedToday = sameDay ? wallet.adsGrantedToday : 0;
  if (grantedToday >= ECONOMY.ads.maxPerDay) return { wallet, granted: 0 };
  if (wallet.earned >= ECONOMY.earnedCap) return { wallet, granted: 0 };
  const granted = Math.min(ECONOMY.ads.rewardPerVideo, ECONOMY.earnedCap - wallet.earned);
  return {
    wallet: { ...wallet, earned: wallet.earned + granted, adsDate: today, adsGrantedToday: grantedToday + 1 },
    granted,
  };
}

/** Mark the one-time "Ngoda (diamonds)" intro as seen. */
export function markNgodaIntroSeen(wallet: WalletState): WalletState {
  return wallet.ngodaIntroSeen ? wallet : { ...wallet, ngodaIntroSeen: true };
}
