// Boosts: caps, deterministic helper rolls and spy reveals (monetisation spec §3, §10.2).

import type { Tile } from '../../core/src/tileset.ts';
import { nextRandom } from './bag.ts';
import type { GameState } from './state.ts';

export type BoostType = 'HINT' | 'SHOW_WHERE' | 'QUICK_WORD' | 'WORD_SPY' | 'SWAP_TILE';

export interface BoostUse {
  boost: BoostType;
  playerId: string;
  turnNumber: number;
}

export interface SpyReveal {
  playerId: string;
  targetPlayerId: string;
  turnNumber: number;
  tiles: Tile[];
}

/** Starting caps per player per game. Hint and Show where share one cap of 3. */
export const BOOST_CAPS: Record<BoostType, number> = {
  HINT: 3,
  SHOW_WHERE: 3,
  QUICK_WORD: 1,
  WORD_SPY: 1,
  SWAP_TILE: 2,
};

export const BOOST_TYPES: BoostType[] = ['HINT', 'SHOW_WHERE', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'];

/** Hint and Show where count toward the same cap. */
export function boostCategory(boost: BoostType): 'HINT' | 'QUICK_WORD' | 'WORD_SPY' | 'SWAP_TILE' {
  return boost === 'SHOW_WHERE' ? 'HINT' : boost;
}

/** Boost uses saved on the game state. Old saved games have no list. */
export function getBoostUses(state: GameState): BoostUse[] {
  return Array.isArray(state.boostsUsed) ? state.boostsUsed : [];
}

export function boostUsedCount(state: GameState, playerId: string, boost: BoostType): number {
  const category = boostCategory(boost);
  return getBoostUses(state).filter((use) => use.playerId === playerId && boostCategory(use.boost) === category).length;
}

export function boostRemaining(state: GameState, playerId: string, boost: BoostType): number {
  return Math.max(0, BOOST_CAPS[boostCategory(boost)] - boostUsedCount(state, playerId, boost));
}

/** Separate boost roll. It is seeded from the game seed and turn, and never changes the bag stream. */
export function boostRandom(seed: number, turnNumber: number, salt: number): number {
  const state = (seed ^ Math.imul(turnNumber + 1, 2654435761) ^ Math.imul(salt + 1, 40503)) >>> 0;
  return nextRandom(state).value;
}

/** Pick a uniform index in [0, count) from the boost roll. */
export function boostPick(seed: number, turnNumber: number, salt: number, count: number): number {
  if (count <= 1) return 0;
  return Math.min(count - 1, Math.floor(boostRandom(seed, turnNumber, salt) * count));
}

/** Reveal up to 3 random tiles from a rack. The rack is not changed. */
export function pickSpyTiles(seed: number, turnNumber: number, rack: readonly Tile[], salt = 0): Tile[] {
  const pool = rack.map((tile) => ({ ...tile }));
  const revealed: Tile[] = [];
  let index = 0;
  while (revealed.length < 3 && pool.length > 0) {
    const pick = boostPick(seed, turnNumber, salt + index, pool.length);
    const [tile] = pool.splice(pick, 1);
    revealed.push(tile);
    index += 1;
  }
  return revealed;
}
