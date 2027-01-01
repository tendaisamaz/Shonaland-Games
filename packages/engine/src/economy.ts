// One config file for all Ngoda (diamond) earning, costs, limits and caps.

export type BoostType = 'HINT' | 'SHOW_WHERE' | 'QUICK_WORD' | 'WORD_SPY' | 'SWAP_TILE';

export type TrialBoost = 'HINT' | 'QUICK_WORD' | 'WORD_SPY' | 'SWAP_TILE';

export interface EconomyConfig {
  readonly currencyName: string;
  readonly currencyLabel: string;
  readonly welcomeGift: number;
  readonly dailyGameReward: number;
  readonly learningWordsPerReward: number;
  readonly learningMaxPerDay: number;
  readonly ads: {
    readonly enabled: boolean;
    readonly rewardPerVideo: number;
    readonly maxPerDay: number;
  };
  /** Earned Ngoda can never go above this. Bought Ngoda is kept separate and is not capped. */
  readonly earnedCap: number;
  readonly boostCosts: Record<BoostType, number>;
  /** Boosts that each get 1 free try per user, once ever. Show where has none. */
  readonly freeTrialBoosts: readonly TrialBoost[];
  /** Uses per game for each player. Hint and Show where share one cap of 3. */
  readonly boostCaps: Record<BoostType, number>;
}

export const ECONOMY: EconomyConfig = {
  currencyName: 'Ngoda',
  currencyLabel: 'Ngoda (diamonds)',
  welcomeGift: 3,
  dailyGameReward: 1,
  learningWordsPerReward: 10,
  learningMaxPerDay: 1,
  ads: {
    enabled: false,
    rewardPerVideo: 1,
    maxPerDay: 10,
  },
  earnedCap: 30,
  boostCosts: {
    HINT: 1,
    SHOW_WHERE: 2,
    QUICK_WORD: 4,
    WORD_SPY: 2,
    SWAP_TILE: 2,
  },
  freeTrialBoosts: ['HINT', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'],
  boostCaps: {
    HINT: 3,
    SHOW_WHERE: 3,
    QUICK_WORD: 1,
    WORD_SPY: 1,
    SWAP_TILE: 2,
  },
};

/** Cost in Ngoda to use a boost. */
export function boostCost(boost: BoostType): number {
  return ECONOMY.boostCosts[boost];
}

/** True when this boost can have a free try for each user. */
export function hasFreeTrialOption(boost: BoostType): boost is TrialBoost {
  return (ECONOMY.freeTrialBoosts as readonly string[]).includes(boost);
}
