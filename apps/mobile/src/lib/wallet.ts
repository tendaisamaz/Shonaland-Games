import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Local token wallet for boosts (monetisation spec §4, §10.1).

export const WALLET_START_TOKENS = 3;
export const WALLET_CAP = 20;
export const BOOST_TOKEN_COST = 1;
export const LEARNING_WORDS_PER_TOKEN = 10;
export const LEARNING_TOKENS_PER_DAY = 3;

/** The four boosts that each get 1 free try per user. */
export type TrialBoost = 'HINT' | 'QUICK_WORD' | 'WORD_SPY' | 'SWAP_TILE';
export const TRIAL_BOOSTS: TrialBoost[] = ['HINT', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'];

export interface WalletState {
  tokens: number;
  /** Day key of the last daily game token. */
  lastDailyDate: string | null;
  /** Day key of the learning grant counters. */
  learningDate: string | null;
  learningGrantedToday: number;
  /** Words added since the last learning token. */
  learningProgress: number;
  /** Boost types whose one free try has been used. */
  freeTrialsUsed: TrialBoost[];
}

const WALLET_KEY = 'shona-word-wars.wallet.v1';

let cached: WalletState | null = null;
let loading: Promise<WalletState> | null = null;
const listeners = new Set<() => void>();

function dayKey(now: number): string {
  const date = new Date(now);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function defaultWallet(): WalletState {
  return {
    tokens: WALLET_START_TOKENS,
    lastDailyDate: null,
    learningDate: null,
    learningGrantedToday: 0,
    learningProgress: 0,
    freeTrialsUsed: [],
  };
}

function normalise(parsed: Partial<WalletState> | null): WalletState {
  const base = defaultWallet();
  if (!parsed || typeof parsed !== 'object') return base;
  const tokens = typeof parsed.tokens === 'number' && Number.isFinite(parsed.tokens) ? Math.round(parsed.tokens) : base.tokens;
  return {
    tokens: Math.max(0, Math.min(WALLET_CAP, tokens)),
    lastDailyDate: typeof parsed.lastDailyDate === 'string' ? parsed.lastDailyDate : null,
    learningDate: typeof parsed.learningDate === 'string' ? parsed.learningDate : null,
    learningGrantedToday:
      typeof parsed.learningGrantedToday === 'number' ? Math.max(0, Math.min(LEARNING_TOKENS_PER_DAY, parsed.learningGrantedToday)) : 0,
    learningProgress: typeof parsed.learningProgress === 'number' ? Math.max(0, Math.min(9, parsed.learningProgress)) : 0,
    freeTrialsUsed: Array.isArray(parsed.freeTrialsUsed)
      ? parsed.freeTrialsUsed.filter((boost): boost is TrialBoost => TRIAL_BOOSTS.includes(boost as TrialBoost))
      : [],
  };
}

/** True when the user has not used the free try of this boost yet. */
export function hasFreeTrial(wallet: WalletState | null, boost: TrialBoost): boolean {
  return !(wallet?.freeTrialsUsed ?? []).includes(boost);
}

async function readRaw(): Promise<WalletState | null> {
  try {
    const raw = await AsyncStorage.getItem(WALLET_KEY);
    if (!raw) return null;
    return normalise(JSON.parse(raw) as Partial<WalletState>);
  } catch {
    return null;
  }
}

async function write(wallet: WalletState): Promise<void> {
  cached = wallet;
  for (const listener of listeners) listener();
  try {
    await AsyncStorage.setItem(WALLET_KEY, JSON.stringify(wallet));
  } catch {
    // Keep the in-memory balance for this session.
  }
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.catch(() => undefined).then(task);
  queue = next.catch(() => undefined);
  return next;
}

/** Use up the one free try of a boost. Returns false if it was already used. */
export function useFreeTrial(boost: TrialBoost): Promise<boolean> {
  return enqueue(async () => {
    const wallet = cached ?? (await readRaw()) ?? defaultWallet();
    if (wallet.freeTrialsUsed.includes(boost)) return false;
    await write({ ...wallet, freeTrialsUsed: [...wallet.freeTrialsUsed, boost] });
    return true;
  });
}

/** Load the wallet. The first load writes the welcome tokens. */
export function loadWallet(): Promise<WalletState> {
  if (cached) return Promise.resolve(cached);
  if (!loading) {
    loading = enqueue(async () => {
      const stored = await readRaw();
      if (stored) {
        cached = stored;
        return stored;
      }
      const fresh = defaultWallet();
      await write(fresh);
      return fresh;
    }).finally(() => {
      loading = null;
    });
  }
  return loading;
}

export function getWalletSnapshot(): WalletState | null {
  return cached;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Live wallet balance for screens. */
export function useWallet(): WalletState | null {
  const [value, setValue] = useState<WalletState | null>(cached);
  useEffect(() => {
    let active = true;
    void loadWallet().then((wallet) => {
      if (active) setValue(wallet);
    });
    const unsubscribe = subscribe(() => setValue(cached));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return value;
}

/** Spend tokens for one boost. Returns false when the balance is too low. */
export function spendToken(count = 1): Promise<boolean> {
  return enqueue(async () => {
    const wallet = cached ?? (await readRaw()) ?? defaultWallet();
    if (wallet.tokens < count) {
      if (!cached) cached = wallet;
      return false;
    }
    await write({ ...wallet, tokens: wallet.tokens - count });
    return true;
  });
}

/** Add 1 token for the first finished game of the day. Returns the tokens added. */
export function grantDailyToken(now = Date.now()): Promise<number> {
  return enqueue(async () => {
    const wallet = cached ?? (await readRaw()) ?? defaultWallet();
    const today = dayKey(now);
    if (wallet.lastDailyDate === today) return 0;
    const tokens = Math.min(WALLET_CAP, wallet.tokens + 1);
    await write({ ...wallet, tokens, lastDailyDate: today });
    return tokens > wallet.tokens ? 1 : 0;
  });
}

/** Add words to the learning count. Each 10 words earns 1 token, up to 3 a day. */
export function recordVocabularyAdded(words = 1, now = Date.now()): Promise<number> {
  if (words <= 0) return Promise.resolve(0);
  return enqueue(async () => {
    const wallet = cached ?? (await readRaw()) ?? defaultWallet();
    const today = dayKey(now);
    const sameDay = wallet.learningDate === today;
    const grantedToday = sameDay ? wallet.learningGrantedToday : 0;
    const progress = (sameDay ? wallet.learningProgress : 0) + words;
    const earnable = Math.min(
      LEARNING_TOKENS_PER_DAY - grantedToday,
      Math.floor(progress / LEARNING_WORDS_PER_TOKEN),
      WALLET_CAP - wallet.tokens,
    );
    const earned = Math.max(0, earnable);
    await write({
      ...wallet,
      tokens: wallet.tokens + earned,
      learningDate: today,
      learningGrantedToday: grantedToday + earned,
      learningProgress: earned > 0 ? progress - earned * LEARNING_WORDS_PER_TOKEN : progress,
    });
    return earned;
  });
}
