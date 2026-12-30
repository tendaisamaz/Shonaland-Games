// Phase 3 derive stage: collect the units actually used by the lexicon.

import { CANDIDATE_ALPHABET } from '../../../packages/core/src/alphabet.ts';
import { compareStrings, type TokenisedWord } from './types.ts';

export const MIN_DERIVED_UNITS = 35;
export const EXPECTED_MIN_UNITS = 40;
export const EXPECTED_MAX_UNITS = 49;

export interface DeriveOptions {
  /** 'corpus' weights each word by its corpus frequency; 'uniform' counts each word once. */
  weight?: 'uniform' | 'corpus';
}

export interface DerivedAlphabet {
  units: string[];
  counts: Record<string, number>;
  totalWeight: number;
  warnings: string[];
}

export function deriveAlphabet(words: readonly TokenisedWord[], opts: DeriveOptions = {}): DerivedAlphabet {
  const mode = opts.weight ?? 'corpus';
  const counts = new Map<string, number>();
  let totalWeight = 0;

  for (const word of words) {
    const weight = mode === 'uniform' ? 1 : Math.max(1, word.frequencyCount);
    for (const token of word.tokens) {
      if (!CANDIDATE_ALPHABET.has(token)) {
        throw new Error(`Token "${token}" in word "${word.word}" is not in the candidate alphabet`);
      }
      counts.set(token, (counts.get(token) ?? 0) + weight);
      totalWeight += weight;
    }
  }

  const units = [...counts.keys()].sort(compareStrings);
  if (units.length < MIN_DERIVED_UNITS) {
    throw new Error(
      `Derived alphabet has ${units.length} units; need at least ${MIN_DERIVED_UNITS}. Check the input and the tokeniser.`,
    );
  }

  const warnings: string[] = [];
  if (units.length < EXPECTED_MIN_UNITS) {
    warnings.push(`Derived alphabet has ${units.length} units; expected ${EXPECTED_MIN_UNITS}-${EXPECTED_MAX_UNITS}.`);
  }

  const sortedCounts: Record<string, number> = {};
  for (const unit of units) sortedCounts[unit] = counts.get(unit)!;

  return { units, counts: sortedCounts, totalWeight, warnings };
}
