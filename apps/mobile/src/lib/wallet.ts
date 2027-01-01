import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  chargeBoost,
  canAfford,
  defaultWallet,
  grantAdReward,
  grantDailyGameReward,
  grantLearningReward,
  hasFreeTrial,
  markNgodaIntroSeen,
  migrateWallet,
  totalNgoda,
  type BoostType,
  type TrialBoost,
  type WalletState,
} from './wallet-core';

// Local Ngoda (diamond) wallet for boosts. Rules live in wallet-core.ts and economy.ts.

export { hasFreeTrial, totalNgoda, canAfford };
export type { TrialBoost, WalletState };

const WALLET_KEY = 'shona-word-wars.wallet.v1';

let cached: WalletState | null = null;
let loading: Promise<WalletState> | null = null;
const listeners = new Set<() => void>();

async function readRaw(): Promise<WalletState | null> {
  try {
    const raw = await AsyncStorage.getItem(WALLET_KEY);
    if (!raw) return null;
    // Old saves used a `tokens` field. migrateWallet turns it into `earned` and keeps free tries.
    return migrateWallet(JSON.parse(raw) as unknown);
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

async function current(): Promise<WalletState> {
  return cached ?? (await readRaw()) ?? defaultWallet();
}

/** Run a wallet change and save the result. The task returns null to leave the wallet unchanged. */
function update(change: (wallet: WalletState) => WalletState | null): Promise<boolean> {
  return enqueue(async () => {
    const wallet = await current();
    const next = change(wallet);
    if (!next) {
      if (!cached) cached = wallet;
      return false;
    }
    await write(next);
    return true;
  });
}

/** Load the wallet. The first load writes the welcome gift. Old saves are migrated here. */
export function loadWallet(): Promise<WalletState> {
  if (cached) return Promise.resolve(cached);
  if (!loading) {
    loading = enqueue(async () => {
      const stored = await readRaw();
      if (stored) {
        cached = stored;
        // Save the new shape so the migration runs only once.
        await write(stored);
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

/** Pay for one boost with Ngoda. Returns false when the balance is too low. */
export function spendNgodaForBoost(boost: BoostType): Promise<boolean> {
  return update((wallet) => chargeBoost(wallet, boost, 'ngoda'));
}

/** Use up the one free try of a boost. Returns false if it was already used or the boost has no free try. */
export function useFreeTrial(boost: TrialBoost): Promise<boolean> {
  return update((wallet) => chargeBoost(wallet, boost, 'free'));
}

/** Add the reward for the first finished game of the day (practice or online). Returns the Ngoda added. */
export async function grantDailyReward(now = Date.now()): Promise<number> {
  let granted = 0;
  await enqueue(async () => {
    const wallet = await current();
    const result = grantDailyGameReward(wallet, now);
    granted = result.granted;
    if (result.wallet !== wallet) await write(result.wallet);
  });
  return granted;
}

/** Add new words to the learning count. 10 new words give 1 Ngoda, up to 1 time a day. */
export async function recordVocabularyAdded(words = 1, now = Date.now()): Promise<number> {
  if (words <= 0) return 0;
  let granted = 0;
  await enqueue(async () => {
    const wallet = await current();
    const result = grantLearningReward(wallet, words, now);
    granted = result.granted;
    if (result.wallet !== wallet) await write(result.wallet);
  });
  return granted;
}

/**
 * Add the reward for one finished rewarded video. 1 Ngoda per video, up to 10 a day.
 * Ads are not live yet: ECONOMY.ads.enabled is false, so this returns 0 until ads are turned on.
 */
export async function grantAdVideoReward(now = Date.now()): Promise<number> {
  let granted = 0;
  await enqueue(async () => {
    const wallet = await current();
    const result = grantAdReward(wallet, now);
    granted = result.granted;
    if (result.wallet !== wallet) await write(result.wallet);
  });
  return granted;
}

/** Remember that the app showed "Ngoda (diamonds)" once. */
export function markNgodaIntroSeenOnce(): Promise<void> {
  return enqueue(async () => {
    const wallet = await current();
    const next = markNgodaIntroSeen(wallet);
    if (next !== wallet) await write(next);
  });
}
