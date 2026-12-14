/** All money in this file is in US dollars; responses carry the rate to the user's currency. */

import type { CurrencyRate } from './market';

export const RWA_TYPES = ['stock', 'etf', 'commodity'] as const;
export type RwaType = (typeof RWA_TYPES)[number];

/** One Solana token that tracks a real-world asset. */
export interface RwaToken {
  mint: string;
  symbol: string;
  name: string;
  issuer: string | null;
  priceUsd: number | null;
  /**
   * How far the price is above (positive) or below the asset's average across all its tokens.
   * Null without a price, or when the token tracks a different amount, such as a gram of gold.
   */
  premiumPercent: number | null;
  /** What sits in the token's Solana pools. */
  liquidityUsd: number | null;
}

export interface RwaAsset {
  id: string;
  symbol: string;
  name: string;
  type: RwaType;
  /** The average price of its tokens on every chain: not the stock exchange's price. */
  priceUsd: number | null;
  change24h: number | null;
  tokens: RwaToken[];
}

export interface RwaResponse extends CurrencyRate {
  /** Assets with at least one Solana token, the biggest first. */
  assets: RwaAsset[];
  /** False while some assets are still waiting to be checked for Solana tokens. */
  complete: boolean;
  attribution: string;
}
