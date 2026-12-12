/** All money in this file is in US dollars; responses carry the rate to the user's currency. */

export interface PoolSummary {
  address: string;
  /** For example "Bonk / SOL". */
  name: string;
  dex: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
}

/** How the latest trades in the biggest pool split between buying and selling. */
export interface TradeFlow {
  trades: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  /** Selling as a share of all volume, 0 to 1. */
  sellShare: number;
  /** ISO times of the oldest and newest trade counted. */
  from: string;
  to: string;
}

export interface LiquiditySummary {
  mint: string;
  /**
   * Added up over the token's top pools (at most 20) against SOL, a stablecoin or another major
   * token. Pools against anything else are ignored: their value can be made up.
   */
  liquidityUsd: number;
  volume24hUsd: number;
  poolsCounted: number;
  oldestPoolAt: string | null;
  /** Whole days since the oldest of those pools was created. */
  ageDays: number | null;
  /** The five deepest pools. */
  topPools: PoolSummary[];
  /** Trades and wallets in the last 24 hours, from this token's point of view. */
  activity24h: { buys: number; sells: number; buyers: number; sellers: number };
  /** Null when the trades could not be read. */
  recent: TradeFlow | null;
}

export const CHART_RANGES = ['1D', '1W', '1M', '1Y'] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

export interface Candle {
  /** UNIX time in seconds at the start of the period. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Multiply dollar amounts by `rate` to show them in `currency`. */
export interface CurrencyRate {
  currency: string;
  rate: number;
  approximate: boolean;
}

export interface MarketResponse extends CurrencyRate {
  summary: LiquiditySummary;
  attribution: string;
}

export interface ChartResponse extends CurrencyRate {
  mint: string;
  range: ChartRange;
  /** Oldest first. */
  candles: Candle[];
  attribution: string;
}
