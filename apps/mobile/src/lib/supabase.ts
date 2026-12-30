import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

// SecureStore warns above about 2 KB on Android. Split large session JSON into chunks.
const CHUNK_SIZE = 1800;
const COUNT_SUFFIX = '.chunks';

let nativeQueue: Promise<unknown> = Promise.resolve();

/** Runs SecureStore work one step at a time so chunk writes never interleave. */
function enqueueNative<T>(task: () => Promise<T>): Promise<T> {
  const run = nativeQueue.then(task, task);
  nativeQueue = run.catch(() => undefined);
  return run;
}

function chunkKey(key: string, index: number): string {
  return `${key}.${index}`;
}

function readWeb(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeWeb(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // The session still works for this page load.
  }
}

function removeWeb(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing else to clear.
  }
}

/**
 * Session storage for Supabase auth.
 * Native builds use the device keychain / keystore through SecureStore.
 * Web preview uses localStorage because SecureStore has no web backend.
 */
const secureSessionStorage: SupportedStorage = {
  async getItem(key) {
    if (Platform.OS === 'web') return readWeb(key);
    return enqueueNative(async () => {
      try {
        const countRaw = await SecureStore.getItemAsync(`${key}${COUNT_SUFFIX}`);
        if (countRaw === null) return null;
        const count = Number.parseInt(countRaw, 10);
        if (!Number.isInteger(count) || count < 1) return null;
        const parts: string[] = [];
        for (let index = 0; index < count; index += 1) {
          const part = await SecureStore.getItemAsync(chunkKey(key, index));
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join('');
      } catch {
        return null;
      }
    });
  },
  async setItem(key, value) {
    if (Platform.OS === 'web') {
      writeWeb(key, value);
      return;
    }
    await enqueueNative(async () => {
      const previousRaw = await SecureStore.getItemAsync(`${key}${COUNT_SUFFIX}`).catch(() => null);
      const previous = Number.parseInt(previousRaw ?? '0', 10) || 0;
      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + CHUNK_SIZE));
      }
      if (chunks.length === 0) chunks.push('');
      for (let index = 0; index < chunks.length; index += 1) {
        await SecureStore.setItemAsync(chunkKey(key, index), chunks[index]);
      }
      await SecureStore.setItemAsync(`${key}${COUNT_SUFFIX}`, String(chunks.length));
      for (let index = chunks.length; index < previous; index += 1) {
        await SecureStore.deleteItemAsync(chunkKey(key, index)).catch(() => undefined);
      }
    });
  },
  async removeItem(key) {
    if (Platform.OS === 'web') {
      removeWeb(key);
      return;
    }
    await enqueueNative(async () => {
      const previousRaw = await SecureStore.getItemAsync(`${key}${COUNT_SUFFIX}`).catch(() => null);
      const previous = Number.parseInt(previousRaw ?? '0', 10) || 0;
      await SecureStore.deleteItemAsync(`${key}${COUNT_SUFFIX}`).catch(() => undefined);
      for (let index = 0; index < previous; index += 1) {
        await SecureStore.deleteItemAsync(chunkKey(key, index)).catch(() => undefined);
      }
    });
  },
};

function isSupabaseConfigured(): boolean {
  return SUPABASE_URL.startsWith('https://') && SUPABASE_ANON_KEY.length > 0;
}

let cachedClient: SupabaseClient | null | undefined;

/** Returns the shared Supabase client, or null when the public env values are missing. */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  if (!isSupabaseConfigured()) {
    cachedClient = null;
    return null;
  }
  try {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: secureSessionStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  } catch {
    cachedClient = null;
  }
  return cachedClient;
}
