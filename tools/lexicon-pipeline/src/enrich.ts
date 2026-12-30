// Phase 3 enrich stage: validate glosses, map parts of speech to a controlled
// vocabulary and assign a dense frequency rank. Examples stay empty unless the
// review CSV provides one; the pipeline never invents examples.

import { compareStrings, type EnrichedWord, type TokenisedWord } from './types.ts';

export const POS_VOCAB: readonly string[] = [
  'noun', 'verb', 'adj', 'adv', 'pron', 'prefix', 'infix', 'intj', 'conj', 'prep', 'num',
];

const POS_ALIASES: Readonly<Record<string, string>> = {
  adjective: 'adj',
  adverb: 'adv',
  pronoun: 'pron',
  interjection: 'intj',
  conjunction: 'conj',
  preposition: 'prep',
  numeral: 'num',
};

export function normalisePos(pos: string, word = ''): { normalized: string; parts: string[] } {
  const rawParts = pos.split('/').map((part) => part.trim().toLowerCase()).filter(Boolean);
  const parts: string[] = [];
  for (const raw of rawParts) {
    const mapped = POS_ALIASES[raw] ?? raw;
    if (!POS_VOCAB.includes(mapped)) {
      throw new Error(`Unknown part of speech "${raw}"${word ? ` for word "${word}"` : ''}`);
    }
    if (!parts.includes(mapped)) parts.push(mapped);
  }
  if (parts.length === 0) {
    throw new Error(`Missing part of speech${word ? ` for word "${word}"` : ''}`);
  }
  return { normalized: parts.join('/'), parts };
}

export interface EnrichOptions {
  /** When true, every word needs an English gloss and a part of speech (v1 gate). */
  requireGloss?: boolean;
}

/** Validate and enrich tokenised words. Output is sorted by frequency rank, then word. */
export function enrichWords(words: readonly TokenisedWord[], opts: EnrichOptions = {}): EnrichedWord[] {
  const prepared = words.map((word) => {
    const gloss = word.gloss.trim().replace(/\s+/g, ' ');
    const posText = word.pos.trim();
    if (opts.requireGloss) {
      if (!gloss) throw new Error(`Missing English gloss for word "${word.word}"`);
      if (!posText) throw new Error(`Missing part of speech for word "${word.word}"`);
    }
    const pos = posText ? normalisePos(posText, word.word) : { normalized: '', parts: [] };
    return { ...word, gloss, pos: pos.normalized, partsOfSpeech: pos.parts };
  });

  // Dense rank: equal frequency counts share a rank, and the next rank is +1.
  const distinctCounts = [...new Set(prepared.map((word) => word.frequencyCount))].sort((a, b) => b - a);
  const rankByCount = new Map<number, number>();
  distinctCounts.forEach((count, index) => rankByCount.set(count, index + 1));

  return prepared
    .map((word) => ({ ...word, frequencyRank: rankByCount.get(word.frequencyCount)! }))
    .sort((a, b) => a.frequencyRank - b.frequencyRank || compareStrings(a.word, b.word));
}
