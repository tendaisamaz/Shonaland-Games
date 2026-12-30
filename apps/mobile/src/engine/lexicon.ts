import { LexiconIndex, wordKey } from '../../../../packages/core/src/lexicon.ts';
import type { LexiconEntry } from '../../../../packages/core/src/lexicon.ts';
import type { TileSet } from '../../../../packages/core/src/tileset.ts';
import { tokenise } from '../../../../packages/core/src/tokenise.ts';
import { BUNDLED_LEXICON } from '@/constants/lexicon';
import words from '../data/lexicon-words.json';
import tileset from '../data/tileset.json';
import glosses from '../data/lexicon-glosses.json';

export const TILESET = tileset as unknown as TileSet;

export const CURRENT_VERSIONS = {
  lexiconVersion: BUNDLED_LEXICON.version,
  tileSetVersion: TILESET.version,
} as const;

export interface WordGloss {
  definitionEnglish?: string;
  partOfSpeech?: string;
  exampleSentence?: string;
  audioRef?: string;
  frequencyRank?: number;
  isCurated?: boolean;
  isIdeophone?: boolean;
}

const GLOSS_MAP = glosses as unknown as Record<string, WordGloss>;
const FREQ_RANK = new Map<string, number>();
(words as string[]).forEach((word, index) => {
  const key = word.toLowerCase();
  if (!FREQ_RANK.has(key)) FREQ_RANK.set(key, index + 1);
});

/** English gloss and grammar data for the draft words that have it. */
export function getGloss(word: string): WordGloss | undefined {
  return GLOSS_MAP[word.trim().toLowerCase()];
}

export function tokeniseWord(word: string): string[] | null {
  return tokenise(word.trim().toLowerCase());
}

/** Frequency order of the bundled draft list (rank 1 = most frequent). */
export function frequencyRankOf(word: string): number | null {
  return FREQ_RANK.get(word.trim().toLowerCase()) ?? null;
}

export { wordKey };

let cachedLexicon: LexiconIndex | null = null;

/** Build the bundled draft lexicon lazily. The 116,777-row index takes about 300 ms. */
export function getLexicon(): LexiconIndex {
  if (cachedLexicon === null) {
    cachedLexicon = new LexiconIndex(
      (words as string[]).map(
        (display) =>
          ({
            display,
            frequencyRank: FREQ_RANK.get(display.toLowerCase()),
            ...getGloss(display),
          }) as LexiconEntry,
      ),
    );
  }
  return cachedLexicon;
}
