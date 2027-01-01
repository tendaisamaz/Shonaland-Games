import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GameState } from '../../../../packages/engine/src/state.ts';
import type { BotDifficulty } from '../../../../packages/engine/src/bot.ts';

export type GameMode = 'bot' | 'online';

export interface SavedGame {
  state: GameState;
  boosts: boolean;
  savedAt: number;
  difficulty?: BotDifficulty;
  mode?: GameMode;
  /** True when the boosts choice was saved by the current app. Old saves default to bot On. */
  boostsSet?: boolean;
}

export interface SaveGameOptions {
  difficulty?: BotDifficulty;
  mode?: GameMode;
}

const ACTIVE_KEY = 'shona-word-wars.active-game.v1';
const RESULT_KEY = 'shona-word-wars.last-result.v1';

// One write queue keeps fast taps from saving an older state after a newer one.
let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const run = writeQueue.catch(() => undefined).then(task);
  writeQueue = run.catch(() => undefined);
  return run;
}

function parseDifficulty(value: unknown): BotDifficulty | undefined {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : undefined;
}

function parseMode(value: unknown): GameMode | undefined {
  return value === 'bot' || value === 'online' ? value : undefined;
}

function parseSaved(raw: string | null): SavedGame | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedGame>;
    if (!parsed || typeof parsed !== 'object') return null;
    const state = parsed.state as GameState | undefined;
    if (!state || typeof state !== 'object') return null;
    if (!Array.isArray(state.players) || state.players.length < 2 || state.players.length > 4) return null;
    if (!Array.isArray(state.board) || !Array.isArray(state.pending) || !Array.isArray(state.bag)) return null;
    if (typeof state.currentPlayerIndex !== 'number' || typeof state.turnNumber !== 'number') return null;
    if (state.status !== 'IN_PROGRESS' && state.status !== 'FINISHED') return null;
    const hasBot = state.players.some((player) => player.isBot);
    const mode = parseMode(parsed.mode) ?? (hasBot ? 'bot' : undefined);
    // Old Pass & Play saves and any one-phone multiplayer game cannot be resumed.
    if (!mode) return null;
    if (mode === 'bot' && !hasBot) return null;
    if (state.players.filter((player) => !player.isBot).length > 1) return null;
    const boostsSet = parsed.boostsSet === true;
    return {
      state,
      // Old bot saves had boosts off by mistake. Bot games now default to On.
      boosts: boostsSet ? parsed.boosts === true : mode === 'bot',
      boostsSet,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      difficulty: parseDifficulty(parsed.difficulty) ?? (hasBot ? 'medium' : undefined),
      mode,
    };
  } catch {
    return null;
  }
}

async function readSaved(key: string): Promise<SavedGame | null> {
  await writeQueue.catch(() => undefined);
  try {
    return parseSaved(await AsyncStorage.getItem(key));
  } catch {
    return null;
  }
}

export function saveActiveGame(state: GameState, boosts: boolean, options: SaveGameOptions = {}): Promise<void> {
  const payload: SavedGame = {
    state,
    boosts,
    boostsSet: true,
    savedAt: Date.now(),
    difficulty: options.difficulty,
    mode: options.mode,
  };
  return enqueueWrite(() => AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(payload)));
}

export function loadActiveGame(): Promise<SavedGame | null> {
  return readSaved(ACTIVE_KEY);
}

export function clearActiveGame(): Promise<void> {
  return enqueueWrite(() => AsyncStorage.removeItem(ACTIVE_KEY));
}

export function saveLastResult(state: GameState, boosts: boolean, options: SaveGameOptions = {}): Promise<void> {
  const payload: SavedGame = {
    state,
    boosts,
    boostsSet: true,
    savedAt: Date.now(),
    difficulty: options.difficulty,
    mode: options.mode,
  };
  return enqueueWrite(() => AsyncStorage.setItem(RESULT_KEY, JSON.stringify(payload)));
}

export function loadLastResult(): Promise<SavedGame | null> {
  return readSaved(RESULT_KEY);
}
