// In-memory lexicon lookup by token_key (spec §11).
// The same lookup will load rows from the bundled or downloaded SQLite file.

import { normaliseWord, tokenKey } from './alphabet.ts';
import { tokenise } from './tokenise.ts';

export interface LexiconEntry {
  display: string;
  definitionEnglish?: string;
  definitionShona?: string;
  partOfSpeech?: string;
  frequencyRank?: number;
  source?: string;
  isCurated?: boolean;
  isIdeophone?: boolean;
  reviewStatus?: string;
}

export class LexiconIndex {
  private readonly byKey = new Map<string, LexiconEntry>();

  /**
   * Build an index. Throws if a word cannot be tokenised, has fewer than
   * 2 tokens (spec §12.2 clean filter), or repeats an existing token_key.
   */
  constructor(entries: Iterable<LexiconEntry>) {
    for (const entry of entries) {
      const key = wordKey(entry.display);
      if (key === null) {
        throw new Error(`Lexicon word is not playable: ${entry.display}`);
      }
      if (this.byKey.has(key)) {
        throw new Error(`Duplicate token_key for word: ${entry.display}`);
      }
      this.byKey.set(key, entry);
    }
  }

  get size(): number {
    return this.byKey.size;
  }

  /** Look up a word in any case or apostrophe form. */
  get(word: string): LexiconEntry | undefined {
    const key = wordKey(word);
    return key === null ? undefined : this.byKey.get(key);
  }

  has(word: string): boolean {
    return this.get(word) !== undefined;
  }

  getByKey(key: string): LexiconEntry | undefined {
    return this.byKey.get(key);
  }
}

/** Normalise, tokenise and join. Returns null if the word is not playable. */
export function wordKey(word: string): string | null {
  const tokens = tokenise(normaliseWord(word));
  if (tokens === null || tokens.length < 2) return null;
  return tokenKey(tokens);
}
