/** CoinGecko's ID for SOL. */
export const SOL_COIN_ID = 'solana';

/** Required on every screen that shows CoinGecko data. */
export const PRICE_ATTRIBUTION = 'Data by CoinGecko API';

export interface CoinPrice {
  price: number;
  /** Percent change over 24 hours, when CoinGecko has it. */
  change24h: number | null;
  /** UNIX time in seconds of CoinGecko's last update. */
  updatedAt: number | null;
  /** True when CoinGecko could not be reached and this is an older cached price. */
  stale: boolean;
  /** True when converted with a separate exchange rate: show it with "≈". */
  approximate: boolean;
}

export interface PricesResponse {
  currency: string;
  /** Keyed by the CoinGecko coin ID or token address asked for. Unknown ones are left out. */
  prices: Record<string, CoinPrice>;
  attribution: typeof PRICE_ATTRIBUTION;
}
