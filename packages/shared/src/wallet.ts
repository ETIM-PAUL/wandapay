/** All money in this file is in US dollars; responses carry the rate to the user's currency. */

import type { CurrencyRate } from './market';

/** Dollar coins: a trade against one states its own value, and they are cash, not positions. */
export const STABLECOINS = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
]);

export interface Holding {
  /** Token address; the wrapped SOL address stands for SOL itself. */
  mint: string;
  /** Null when CoinGecko does not know the token. */
  symbol: string | null;
  name: string | null;
  amount: number;
  /** Null when there is no price, which also leaves it out of the total. */
  priceUsd: number | null;
  valueUsd: number | null;
  change24h: number | null;
}

/** Profit and loss on one token, at average cost. */
export interface TokenPnl {
  mint: string;
  symbol: string | null;
  realizedUsd: number;
  unrealizedUsd: number;
  boughtUsd: number;
  soldUsd: number;
  buys: number;
  sells: number;
  /** True when some of the token has no known cost, such as one received as a transfer. */
  partial: boolean;
}

/** "coingecko" is CoinGecko's wallet data; "chain" is worked out from the wallet's transactions. */
export type WalletSource = 'coingecko' | 'chain';

export interface WalletPnl {
  source: WalletSource;
  realizedUsd: number;
  unrealizedUsd: number;
  tokens: TokenPnl[];
  /** False when older or not yet loaded transactions are missing from the figures. */
  complete: boolean;
}

export interface TradeSide {
  mint: string;
  symbol: string | null;
  amount: number;
}

export interface WalletTrade {
  signature: string;
  /** ISO time. */
  time: string;
  from: TradeSide;
  to: TradeSide;
  /** Null when neither side has a price to go by. */
  valueUsd: number | null;
}

export interface WalletResponse extends CurrencyRate {
  address: string;
  totalValueUsd: number;
  /** Most valuable first. */
  holdings: Holding[];
  /** Null when the history could not be read; the holdings still stand. */
  pnl: WalletPnl | null;
  attribution: string;
}

export interface WalletTradesResponse extends CurrencyRate {
  address: string;
  source: WalletSource;
  /** Newest first. */
  trades: WalletTrade[];
  complete: boolean;
  attribution: string;
}
