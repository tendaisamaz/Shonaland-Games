import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GameState } from '../../../../packages/engine/src/state.ts';

export interface AppStats {
  gamesFinished: number;
  /** Games where the first player (Player 1) won. */
  firstPlayerWins: number;
  bestPlay: number;
  bestWord: string;
  wordsPlayed: number;
}

export const DEFAULT_STATS: AppStats = {
  gamesFinished: 0,
  firstPlayerWins: 0,
  bestPlay: 0,
  bestWord: '',
  wordsPlayed: 0,
};

const STATS_KEY = 'shona-word-wars.stats.v1';

let queue: Promise<void> = Promise.resolve();

async function readRaw(): Promise<AppStats> {
  try {
    const raw = await AsyncStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<AppStats>;
    return {
      gamesFinished: parsed.gamesFinished ?? 0,
      firstPlayerWins: parsed.firstPlayerWins ?? 0,
      bestPlay: parsed.bestPlay ?? 0,
      bestWord: parsed.bestWord ?? '',
      wordsPlayed: parsed.wordsPlayed ?? 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export async function loadStats(): Promise<AppStats> {
  await queue.catch(() => undefined);
  return readRaw();
}

export function recordFinishedGame(state: GameState, options: { mode?: 'pass' | 'bot' | 'online' } = {}): Promise<void> {
  const next = queue.catch(() => undefined).then(async () => {
    const stats = await readRaw();
    stats.gamesFinished += 1;
    const firstPlayer = state.players[0];
    const isPassAndPlay =
      options.mode !== 'bot' && options.mode !== 'online' && !state.players.some((player) => player.isBot);
    if (isPassAndPlay && firstPlayer && state.endgame?.winnerIds.includes(firstPlayer.id)) {
      stats.firstPlayerWins += 1;
    }
    for (const move of state.moveLog) {
      if (move.type !== 'PLAY') continue;
      stats.wordsPlayed += move.words.length;
      if (move.score > stats.bestPlay) {
        stats.bestPlay = move.score;
        stats.bestWord = move.words[0]?.text ?? '';
      }
    }
    try {
      await AsyncStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      // Keep stats in memory only for this session.
    }
  });
  queue = next.catch(() => undefined);
  return next;
}
