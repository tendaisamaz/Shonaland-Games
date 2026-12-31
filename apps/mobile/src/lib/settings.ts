import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AppSettings {
  soundEffects: boolean;
  haptics: boolean;
  quickPass: boolean;
  scorePreview: boolean;
  autoZoom: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  soundEffects: true,
  haptics: true,
  quickPass: false,
  scorePreview: false,
  autoZoom: true,
};

const SETTINGS_KEY = 'shona-word-wars.settings.v1';

let cached: AppSettings = { ...DEFAULT_SETTINGS };
let loaded = false;
let loading: Promise<AppSettings> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export async function loadSettings(): Promise<AppSettings> {
  if (loaded) return cached;
  if (!loading) {
    loading = AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => {
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<AppSettings>;
            cached = {
              soundEffects: parsed.soundEffects !== false,
              haptics: parsed.haptics !== false,
              quickPass: parsed.quickPass === true,
              scorePreview: parsed.scorePreview === true,
              autoZoom: parsed.autoZoom !== false,
            };
          } catch {
            cached = { ...DEFAULT_SETTINGS };
          }
        }
        loaded = true;
        return cached;
      })
      .catch(() => {
        loaded = true;
        return cached;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  await loadSettings();
  cached = { ...cached, ...patch };
  notify();
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(cached));
  } catch {
    // Keep the in-memory value for this session.
  }
}

export function getSettingsSnapshot(): AppSettings {
  return cached;
}

export function useSettings(): AppSettings {
  const [value, setValue] = useState<AppSettings>(cached);
  useEffect(() => {
    let active = true;
    void loadSettings().then((settings) => {
      if (active) setValue(settings);
    });
    const listener = () => setValue(cached);
    listeners.add(listener);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);
  return value;
}
