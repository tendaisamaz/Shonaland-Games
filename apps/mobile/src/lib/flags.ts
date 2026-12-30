import AsyncStorage from '@react-native-async-storage/async-storage';

const FLAGS_KEY = 'shona-word-wars.flags.v1';

interface AppFlags {
  firstRunDone: boolean;
  tourSeen: boolean;
}

const DEFAULT_FLAGS: AppFlags = { firstRunDone: false, tourSeen: false };

let cached: AppFlags = { ...DEFAULT_FLAGS };
let loaded = false;

async function readFlags(): Promise<AppFlags> {
  if (loaded) return cached;
  try {
    const raw = await AsyncStorage.getItem(FLAGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppFlags>;
      cached = {
        firstRunDone: parsed.firstRunDone === true,
        tourSeen: parsed.tourSeen === true,
      };
    }
  } catch {
    cached = { ...DEFAULT_FLAGS };
  }
  loaded = true;
  return cached;
}

async function writeFlags(patch: Partial<AppFlags>): Promise<AppFlags> {
  await readFlags();
  cached = { ...cached, ...patch };
  try {
    await AsyncStorage.setItem(FLAGS_KEY, JSON.stringify(cached));
  } catch {
    // Keep the value for this session.
  }
  return cached;
}

export async function loadFlags(): Promise<AppFlags> {
  return readFlags();
}

export async function markFirstRunDone(): Promise<void> {
  await writeFlags({ firstRunDone: true });
}

export async function markTourSeen(): Promise<void> {
  await writeFlags({ tourSeen: true });
}
