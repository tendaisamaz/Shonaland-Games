// Phase 3 tokenise stage: re-tokenise every word with the core tokeniser,
// log failures to unrecognised.txt and fail when the failure rate is over 1%.

import fs from 'node:fs';
import path from 'node:path';
import { normaliseWord, tokenKey } from '../../../packages/core/src/alphabet.ts';
import { tokenise } from '../../../packages/core/src/tokenise.ts';
import { MAX_TOKENS, MIN_TOKENS } from './clean.ts';
import { compareStrings, type SourceWord, type TokenisedWord } from './types.ts';

export const MAX_TOKENISE_FAILURE_RATE = 0.01;

export interface TokeniseFailure {
  word: string;
  reason: string;
}

export interface TokeniseResult {
  words: TokenisedWord[];
  failures: TokeniseFailure[];
  failureRate: number;
  duplicates: number;
}

export function runTokeniseStage(words: readonly SourceWord[]): TokeniseResult {
  const byKey = new Map<string, TokenisedWord>();
  const failures: TokeniseFailure[] = [];
  let duplicates = 0;

  for (const source of words) {
    const normalised = normaliseWord(source.word);
    const tokens = tokenise(normalised);
    if (tokens === null) {
      failures.push({ word: source.word, reason: 'untokenisable' });
      continue;
    }
    if (tokens.length < MIN_TOKENS) {
      failures.push({ word: source.word, reason: 'too_short' });
      continue;
    }
    if (tokens.length > MAX_TOKENS) {
      failures.push({ word: source.word, reason: 'too_long' });
      continue;
    }
    if (tokens.join('') !== normalised) {
      failures.push({ word: source.word, reason: 'join_mismatch' });
      continue;
    }
    if (normalised !== source.word) {
      failures.push({ word: source.word, reason: 'not_normalised' });
      continue;
    }
    const key = tokenKey(tokens);
    if (key !== source.tokenKey) {
      failures.push({ word: source.word, reason: 'token_key_mismatch' });
      continue;
    }
    const existing = byKey.get(key);
    if (existing) {
      duplicates += 1;
      continue;
    }
    byKey.set(key, {
      ...source,
      word: normalised,
      tokenKey: key,
      tokens,
      tokensText: tokens.join(' '),
    });
  }

  const out = [...byKey.values()].sort((a, b) => compareStrings(a.word, b.word));
  const total = words.length;
  return {
    words: out,
    failures,
    failureRate: total === 0 ? 0 : failures.length / total,
    duplicates,
  };
}

/** Returns an error message when the tokenise stage should stop the build. */
export function tokeniseGateError(result: TokeniseResult): string | null {
  if (result.failureRate > MAX_TOKENISE_FAILURE_RATE) {
    return `Tokenise failure rate ${(result.failureRate * 100).toFixed(2)}% is over 1% (${result.failures.length} failures)`;
  }
  if (result.words.length === 0) return 'No words left after tokenise stage';
  return null;
}

export function writeUnrecognised(outDir: string, failures: readonly TokeniseFailure[]): string {
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'unrecognised.txt');
  const lines = ['word\treason', ...failures.map((f) => `${f.word}\t${f.reason}`)];
  fs.writeFileSync(file, lines.join('\n') + '\n');
  return file;
}
