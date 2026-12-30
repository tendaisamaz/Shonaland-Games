import { CANDIDATE_ALPHABET, MAX_UNIT_LENGTH, normaliseWord } from './alphabet.ts';

/**
 * Longest-match-first tokeniser (spec §3.1): try 3, then 2, then 1 units.
 * Returns null if any character cannot be matched to a unit.
 */
export function tokenise(word: string): string[] | null {
  const normalised = normaliseWord(word);
  const tokens: string[] = [];
  let i = 0;
  while (i < normalised.length) {
    let matched = false;
    for (let len = MAX_UNIT_LENGTH; len >= 1; len--) {
      const candidate = normalised.slice(i, i + len);
      if (CANDIDATE_ALPHABET.has(candidate)) {
        tokens.push(candidate);
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) return null;
  }
  return tokens;
}
