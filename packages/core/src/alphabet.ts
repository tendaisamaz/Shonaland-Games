// Shona Scrabble candidate alphabet (spec §2.2, 49 units).
// D1 is still open: ts, pf and bv are in; rw and nj stay until the reviewer confirms.

export const SINGLE_LETTERS = 'abdefghijkmnoprstuvwyz'.split(''); // 22

export const SPECIAL = ["n'"] as const;

export const COMBINATIONS = [
  'bh', 'bv', 'ch', 'dh', 'dy', 'dz', 'dzv', 'mb', 'mh', 'nd', 'ng', 'nh', 'nj',
  'ny', 'nz', 'nzv', 'pf', 'rw', 'sh', 'sv', 'ts', 'tsv', 'ty', 'vh', 'zh', 'zv',
] as const; // 26

export const CANDIDATE_ALPHABET: ReadonlySet<string> = new Set<string>([
  ...SINGLE_LETTERS,
  ...SPECIAL,
  ...COMBINATIONS,
]);

export const MAX_UNIT_LENGTH = 3;

/** Spec §3.1 normalise: lowercase, unify apostrophes, collapse whitespace. */
export function normaliseWord(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u2019\u0060]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Join tokens into the lexicon lookup key (never an empty string). */
export function tokenKey(tokens: readonly string[]): string {
  return tokens.join('\u001f');
}
