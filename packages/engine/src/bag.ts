// Seeded tile bag helpers (spec §5, §7). Deterministic for a given seed and rng state.

import type { Tile, TileSet } from '../../core/src/tileset.ts';

export const RACK_SIZE = 7;

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** One step of mulberry32. Returns a value in [0, 1) and the next state. */
export function nextRandom(state: number): { value: number; state: number } {
  const nextState = (state + 0x6d2b79f5) >>> 0;
  let t = nextState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: nextState };
}

/** Fisher-Yates shuffle with the seeded stream. Input array is not changed. */
export function shuffleWithRng<T>(items: readonly T[], rngState: number): { items: T[]; rngState: number } {
  const out = [...items];
  let state = rngState >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    const roll = nextRandom(state);
    state = roll.state;
    const j = Math.floor(roll.value * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return { items: out, rngState: state };
}

/** Build the full tile list and shuffle it with the seed. Draws pop from the end. */
export function createBag(tileSet: TileSet, seed: number): { bag: Tile[]; rngState: number } {
  const units = Object.keys(tileSet.counts).sort(compareStrings);
  const tiles: Tile[] = [];
  for (const unit of units) {
    const count = tileSet.counts[unit];
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(`Bad tile count for unit "${unit}": ${count}`);
    }
    for (let i = 1; i <= count; i++) {
      tiles.push({ id: `${unit}#${i}`, token: unit, isBlank: false });
    }
  }
  const blankCount = tileSet.blankCount;
  if (!Number.isInteger(blankCount) || blankCount < 0) {
    throw new Error(`Bad blank count: ${blankCount}`);
  }
  for (let i = 1; i <= blankCount; i++) {
    tiles.push({ id: `blank#${i}`, token: null, isBlank: true });
  }
  const shuffled = shuffleWithRng(tiles, seed >>> 0);
  return { bag: shuffled.items, rngState: shuffled.rngState };
}

/** Draw up to count tiles from the end of the bag. Returns a new bag array. */
export function drawFromBag(bag: readonly Tile[], count: number): { drawn: Tile[]; bag: Tile[] } {
  const remaining = [...bag];
  const drawn: Tile[] = [];
  const take = Math.max(0, Math.min(count, remaining.length));
  for (let i = 0; i < take; i++) {
    drawn.push(remaining.pop()!);
  }
  return { drawn, bag: remaining };
}

/** Draw tiles until the rack has up to 7 tiles, capped by what is left in the bag. */
export function fillRack(rack: readonly Tile[], bag: readonly Tile[]): { rack: Tile[]; bag: Tile[] } {
  const need = Math.max(0, RACK_SIZE - rack.length);
  if (need === 0) return { rack: [...rack], bag: [...bag] };
  const result = drawFromBag(bag, need);
  return { rack: [...rack, ...result.drawn], bag: result.bag };
}
