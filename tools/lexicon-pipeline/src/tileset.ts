// Phase 3 tile set generator (spec §5.2).
// Deterministic: the same unit counts and version always give the same tile set.

import { compareStrings } from './types.ts';

export const TOTAL_UNIT_TILES = 98;
export const BLANK_COUNT = 2;
export const TOTAL_TILES = 100;
export const MIN_UNIT_TILES = 1;
export const MAX_UNIT_TILES = 14;
export const RACK_SIZE = 7;
export const VOWELS: ReadonlySet<string> = new Set(['a', 'e', 'i', 'o', 'u']);
export const VOWEL_SHARE_MIN = 0.38;
export const VOWEL_SHARE_MAX = 0.45;
// Tuned from 0.4 after the Phase 9 bot simulation gave 15.54% scoreless turns.
// 45% is the top of the allowed vowel gate (38-45%) and brings the draft to the target range.
export const VOWEL_TARGET_SHARE = 0.45;
export const MIN_VOWELS_PER_RACK = 2.5;
export const N_APOSTROPHE_POINTS = 8;

export interface TilesetOptions {
  version: string;
}

export interface GeneratedTileset {
  version: string;
  alphabet: string[];
  /** Tile count in the bag for each unit; blanks are counted by blankCount. */
  counts: Record<string, number>;
  /** Points for each unit. The most common units get 1 point. */
  points: Record<string, number>;
  blankCount: number;
  unitTiles: number;
  totalTiles: number;
  /** Vowel tiles divided by total tiles (100, including blanks). */
  vowelShare: number;
  vowelsPerRack: number;
  /** Raw token weights used as input for transparency. */
  tokenCounts: Record<string, number>;
}

/**
 * Allocate `total` tiles over `units` with min/max bounds.
 * Weights are square roots of the token counts (spec §5.2 step 2-3).
 * Uses round + largest-remainder adjustment, with deterministic tie-breaks.
 */
function allocateBounded(
  inputUnits: readonly string[],
  tokenCounts: Readonly<Record<string, number>>,
  total: number,
  min: number,
  max: number,
): Map<string, number> {
  const units = [...inputUnits].sort(compareStrings);
  const lowest = units.length * min;
  const highest = units.length * max;
  if (total < lowest || total > highest) {
    throw new Error(`Cannot allocate ${total} tiles over ${units.length} units with bounds ${min}-${max}`);
  }

  const weights = new Map<string, number>();
  let weightSum = 0;
  for (const unit of units) {
    const raw = tokenCounts[unit] ?? 0;
    const weight = Math.sqrt(Math.max(0, raw));
    weights.set(unit, weight);
    weightSum += weight;
  }
  if (weightSum === 0) {
    for (const unit of units) weights.set(unit, 1);
    weightSum = units.length;
  }

  const quota = new Map<string, number>();
  const alloc = new Map<string, number>();
  let sum = 0;
  for (const unit of units) {
    const q = (total * weights.get(unit)!) / weightSum;
    quota.set(unit, q);
    const value = Math.min(max, Math.max(min, Math.round(q)));
    alloc.set(unit, value);
    sum += value;
  }

  // Too many tiles: remove from the unit furthest above its quota.
  while (sum > total) {
    let best: string | null = null;
    for (const unit of units) {
      const a = alloc.get(unit)!;
      if (a <= min) continue;
      if (best === null) {
        best = unit;
        continue;
      }
      const excessA = a - quota.get(unit)!;
      const excessB = alloc.get(best)! - quota.get(best)!;
      const better =
        excessA > excessB ||
        (excessA === excessB && quota.get(unit)! > quota.get(best)!) ||
        (excessA === excessB && quota.get(unit)! === quota.get(best)! && compareStrings(unit, best) < 0);
      if (better) best = unit;
    }
    if (best === null) throw new Error('Cannot reduce tile allocation');
    alloc.set(best, alloc.get(best)! - 1);
    sum -= 1;
  }

  // Too few tiles: add to the unit furthest below its quota.
  while (sum < total) {
    let best: string | null = null;
    for (const unit of units) {
      const a = alloc.get(unit)!;
      if (a >= max) continue;
      if (best === null) {
        best = unit;
        continue;
      }
      const deficitA = quota.get(unit)! - a;
      const deficitB = quota.get(best)! - alloc.get(best)!;
      const better =
        deficitA > deficitB ||
        (deficitA === deficitB && quota.get(unit)! > quota.get(best)!) ||
        (deficitA === deficitB && quota.get(unit)! === quota.get(best)! && compareStrings(unit, best) < 0);
      if (better) best = unit;
    }
    if (best === null) throw new Error('Cannot increase tile allocation');
    alloc.set(best, alloc.get(best)! + 1);
    sum += 1;
  }

  return alloc;
}

export function generateTileset(
  unitCounts: Readonly<Record<string, number>>,
  opts: TilesetOptions,
): GeneratedTileset {
  const units = Object.entries(unitCounts)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([unit]) => unit)
    .sort(compareStrings);
  if (units.length === 0) throw new Error('Cannot generate a tile set with no units');

  // Spec §5.2 step 2-3: square-root shares, min 1, round, adjust to 98, cap 14.
  const alloc = allocateBounded(units, unitCounts, TOTAL_UNIT_TILES, MIN_UNIT_TILES, MAX_UNIT_TILES);

  // Spec §5.2 step 4: vowel gate. Vowel share uses all 100 tiles (98 + 2 blanks).
  const vowelUnits = units.filter((unit) => VOWELS.has(unit));
  const consonantUnits = units.filter((unit) => !VOWELS.has(unit));
  const currentVowels = vowelUnits.reduce((sum, unit) => sum + alloc.get(unit)!, 0);
  const currentShare = currentVowels / TOTAL_TILES;
  if (
    vowelUnits.length > 0 &&
    consonantUnits.length > 0 &&
    (currentShare < VOWEL_SHARE_MIN || currentShare > VOWEL_SHARE_MAX)
  ) {
    const minVowels = vowelUnits.length * MIN_UNIT_TILES;
    const maxVowels = vowelUnits.length * MAX_UNIT_TILES;
    const minConsonants = consonantUnits.length * MIN_UNIT_TILES;
    const maxConsonants = consonantUnits.length * MAX_UNIT_TILES;
    const lowerTarget = Math.max(minVowels, TOTAL_UNIT_TILES - maxConsonants);
    const upperTarget = Math.min(maxVowels, TOTAL_UNIT_TILES - minConsonants);
    if (lowerTarget > upperTarget) {
      throw new Error('Vowel gate cannot be met with the derived alphabet and tile bounds');
    }
    const wanted = Math.round(VOWEL_TARGET_SHARE * TOTAL_TILES);
    const targetVowelTiles = Math.min(upperTarget, Math.max(lowerTarget, wanted));
    const vowelAlloc = allocateBounded(vowelUnits, unitCounts, targetVowelTiles, MIN_UNIT_TILES, MAX_UNIT_TILES);
    const consonantAlloc = allocateBounded(
      consonantUnits,
      unitCounts,
      TOTAL_UNIT_TILES - targetVowelTiles,
      MIN_UNIT_TILES,
      MAX_UNIT_TILES,
    );
    for (const [unit, count] of vowelAlloc) alloc.set(unit, count);
    for (const [unit, count] of consonantAlloc) alloc.set(unit, count);
  }

  // Spec §5.2 step 5: points by cumulative frequency tier.
  const totalCount = units.reduce((sum, unit) => sum + unitCounts[unit], 0);
  const byFrequency = [...units].sort(
    (a, b) => unitCounts[b] - unitCounts[a] || compareStrings(a, b),
  );
  const pointsByUnit = new Map<string, number>();
  let cumulative = 0;
  for (const unit of byFrequency) {
    const before = totalCount > 0 ? cumulative / totalCount : 0;
    let points: number;
    if (before < 0.6) points = 1;
    else if (before < 0.85) points = 2;
    else if (before < 0.95) points = 3;
    else if (before < 0.99) points = 4;
    else points = 6;
    pointsByUnit.set(unit, points);
    cumulative += unitCounts[unit];
  }
  if (pointsByUnit.has("n'")) pointsByUnit.set("n'", N_APOSTROPHE_POINTS);

  const counts: Record<string, number> = {};
  const points: Record<string, number> = {};
  const tokenCounts: Record<string, number> = {};
  let unitTiles = 0;
  let vowelTiles = 0;
  for (const unit of units) {
    const count = alloc.get(unit)!;
    counts[unit] = count;
    points[unit] = pointsByUnit.get(unit)!;
    tokenCounts[unit] = unitCounts[unit];
    unitTiles += count;
    if (VOWELS.has(unit)) vowelTiles += count;
  }

  const totalTiles = unitTiles + BLANK_COUNT;
  const vowelShare = vowelTiles / TOTAL_TILES;
  return {
    version: opts.version,
    alphabet: units,
    counts,
    points,
    blankCount: BLANK_COUNT,
    unitTiles,
    totalTiles,
    vowelShare,
    vowelsPerRack: Math.round(vowelShare * RACK_SIZE * 100) / 100,
    tokenCounts,
  };
}
