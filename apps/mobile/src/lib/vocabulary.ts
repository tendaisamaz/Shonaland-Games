import AsyncStorage from '@react-native-async-storage/async-storage';
import { normaliseWord } from '../../../../packages/core/src/alphabet.ts';
import { tokenise } from '../../../../packages/core/src/tokenise.ts';
import { getGloss, getLexicon, wordKey } from './lexicon-bridge';
import { recordVocabularyAdded } from './wallet';

export interface VocabularyEntry {
  word: string;
  wordKey: string;
  tokens: string[];
  definitionEnglish?: string;
  partOfSpeech?: string;
  exampleSentence?: string;
  audioRef?: string;
  firstPlayedAt: number;
  lastPlayedAt: number;
  playCount: number;
  mastered: boolean;
  favourite: boolean;
}

const VOCABULARY_KEY = 'shona-word-wars.vocabulary.v1';

let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): Promise<void> {
  const next = queue.catch(() => undefined).then(task);
  queue = next.catch(() => undefined);
  return next;
}

async function readRaw(): Promise<VocabularyEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(VOCABULARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VocabularyEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function readVocabulary(): Promise<VocabularyEntry[]> {
  await queue.catch(() => undefined);
  return readRaw();
}

async function writeVocabulary(entries: VocabularyEntry[]): Promise<void> {
  try {
    await AsyncStorage.setItem(VOCABULARY_KEY, JSON.stringify(entries));
  } catch {
    // Learning data stays in memory for this session.
  }
}

function makeEntry(word: string, now: number, previous?: VocabularyEntry): VocabularyEntry | null {
  const display = normaliseWord(word);
  const tokens = tokenise(display);
  const key = wordKey(display);
  if (!tokens || key === null) return null;
  const gloss = getGloss(display);
  return {
    word: display,
    wordKey: key,
    tokens,
    definitionEnglish: gloss?.definitionEnglish,
    partOfSpeech: gloss?.partOfSpeech,
    exampleSentence: gloss?.exampleSentence,
    audioRef: gloss?.audioRef,
    firstPlayedAt: previous?.firstPlayedAt ?? now,
    lastPlayedAt: now,
    playCount: (previous?.playCount ?? 0) + 1,
    mastered: previous?.mastered ?? false,
    favourite: previous?.favourite ?? false,
  };
}

/** Add every word from a valid play to the local vocabulary table. */
export function addPlayedWords(words: readonly string[]): Promise<void> {
  if (words.length === 0) return Promise.resolve();
  return enqueue(async () => {
    const entries = await readRaw();
    const byKey = new Map(entries.map((entry) => [entry.wordKey, entry]));
    const now = Date.now();
    for (const word of words) {
      const display = normaliseWord(word);
      const key = wordKey(display);
      if (key === null) continue;
      const entry = makeEntry(display, now, byKey.get(key));
      if (entry) byKey.set(key, entry);
    }
    await writeVocabulary(Array.from(byKey.values()));
  });
}

export function loadVocabulary(): Promise<VocabularyEntry[]> {
  return readVocabulary();
}

export function getVocabularyEntry(word: string): Promise<VocabularyEntry | null> {
  const key = wordKey(normaliseWord(word));
  if (key === null) return Promise.resolve(null);
  return readVocabulary().then((entries) => entries.find((entry) => entry.wordKey === key) ?? null);
}

export async function updateVocabularyEntry(
  word: string,
  patch: Partial<Pick<VocabularyEntry, 'mastered' | 'favourite'>>,
): Promise<VocabularyEntry | null> {
  await enqueue(async () => {
    const entries = await readRaw();
    const key = wordKey(normaliseWord(word));
    const index = key === null ? -1 : entries.findIndex((entry) => entry.wordKey === key);
    if (index < 0) return;
    entries[index] = { ...entries[index], ...patch };
    await writeVocabulary(entries);
  });
  return getVocabularyEntry(word);
}

export async function addVocabularyWord(word: string): Promise<VocabularyEntry | null> {
  let addedNewWord = false;
  await enqueue(async () => {
    const entries = await readRaw();
    const display = normaliseWord(word);
    const key = wordKey(display);
    if (key === null) return;
    // Only real words from the bundled lexicon count. This stops made-up words from earning Ngoda.
    if (!getLexicon().has(display)) return;
    const existing = entries.find((entry) => entry.wordKey === key);
    const entry = makeEntry(display, Date.now(), existing);
    if (!entry) return;
    // Adding by hand does not count as a play.
    entry.playCount = existing?.playCount ?? 0;
    if (existing) {
      const index = entries.findIndex((item) => item.wordKey === key);
      entries[index] = entry;
    } else {
      entries.push(entry);
      addedNewWord = true;
    }
    await writeVocabulary(entries);
  });
  if (addedNewWord) {
    // Learning earns Ngoda: 10 unique new words give 1 Ngoda, up to 1 a day.
    void recordVocabularyAdded(1).catch(() => undefined);
  }
  return getVocabularyEntry(word);
}
