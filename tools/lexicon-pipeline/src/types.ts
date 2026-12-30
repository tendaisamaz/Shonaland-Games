// Shared types for the Phase 3 lexicon build.

export type ReviewStatus = 'reviewed' | 'unreviewed' | 'needs_gloss';

export interface SourceWord {
  word: string;
  tokenKey: string;
  pos: string;
  gloss: string;
  frequencyCount: number;
  sourceCount: number;
  sources: string[];
  reviewStatus: ReviewStatus;
  isCurated: boolean;
  isIdeophone: boolean;
  nounClass: string;
  exampleSentence: string;
}

export interface TokenisedWord extends SourceWord {
  tokens: string[];
  tokensText: string;
}

export interface EnrichedWord extends TokenisedWord {
  partsOfSpeech: string[];
  frequencyRank: number;
}

/** Deterministic string compare (code point order, not locale order). */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
