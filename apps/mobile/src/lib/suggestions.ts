import AsyncStorage from '@react-native-async-storage/async-storage';
import { normaliseWord } from '../../../../packages/core/src/alphabet.ts';

export interface WordSuggestion {
  id: string;
  word: string;
  note: string;
  createdAt: number;
  status: 'pending' | 'uploaded';
}

const SUGGESTIONS_KEY = 'shona-word-wars.suggestions.v1';

async function readSuggestions(): Promise<WordSuggestion[]> {
  try {
    const raw = await AsyncStorage.getItem(SUGGESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WordSuggestion[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadSuggestions(): Promise<WordSuggestion[]> {
  return readSuggestions();
}

export async function saveSuggestion(word: string, note: string): Promise<WordSuggestion> {
  const entries = await readSuggestions();
  const entry: WordSuggestion = {
    id: `s-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    word: normaliseWord(word),
    note: note.trim(),
    createdAt: Date.now(),
    status: 'pending',
  };
  const duplicate = entries.find((item) => item.word === entry.word && item.note === entry.note);
  if (duplicate) return duplicate;
  entries.unshift(entry);
  await AsyncStorage.setItem(SUGGESTIONS_KEY, JSON.stringify(entries.slice(0, 200)));
  return entry;
}

/**
 * Stub upload: there is no curator endpoint in this build. Suggestions stay
 * marked pending so a future release can send them when online.
 */
export async function uploadPendingSuggestions(): Promise<{ uploaded: number; pending: number }> {
  const entries = await readSuggestions();
  return { uploaded: 0, pending: entries.filter((entry) => entry.status === 'pending').length };
}
