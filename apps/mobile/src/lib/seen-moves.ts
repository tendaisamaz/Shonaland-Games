import AsyncStorage from '@react-native-async-storage/async-storage';

// How many moves of each game the player has already seen animated.
// A move is counted only after its animation ends, so it plays once, also after a restart.
const KEY = 'shona-word-wars.seen-moves.v1';

let cache: Record<string, number> | null = null;
let queue: Promise<void> = Promise.resolve();

async function readMap(): Promise<Record<string, number>> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const map: Record<string, number> = {};
    for (const [gameId, value] of Object.entries(parsed ?? {})) {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) map[gameId] = value;
    }
    cache = map;
  } catch {
    cache = {};
  }
  return cache;
}

export async function getSeenMoves(gameId: string): Promise<number> {
  await queue.catch(() => undefined);
  const map = await readMap();
  return map[gameId] ?? 0;
}

export async function markMovesSeen(gameId: string, count: number): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(async () => {
      const map = await readMap();
      if ((map[gameId] ?? 0) >= count) return;
      map[gameId] = count;
      try {
        await AsyncStorage.setItem(KEY, JSON.stringify(map));
      } catch {
        // Keep the value in memory for this session.
      }
    });
  await queue;
}
