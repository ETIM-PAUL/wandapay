import type { SafetyResponse } from './safety';

/** Wrapped SOL stands for SOL in Jupiter and in the rest of the app. */
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_DECIMALS = 9;

/** What a swap is paid in, or paid out as: the two coins people actually hold. */
export const SWAP_WITH = ['SOL', 'USDC'] as const;
export type SwapWith = (typeof SWAP_WITH)[number];
export type SwapSide = 'buy' | 'sell';

/** Slippage the app offers, and the most the server will ever allow. */
export const SLIPPAGE_CHOICES_BPS = [50, 100, 300] as const;
export const DEFAULT_SLIPPAGE_BPS = 100;
export const MAX_SLIPPAGE_BPS = 500;
/** A quote is only good for this long; after it the app asks for a new one. */
export const QUOTE_SECONDS = 30;

export interface SwapQuoteRequest {
  /** The token being bought or sold. */
  mint: string;
  side: SwapSide;
  /** The coin it is paid with (buy) or paid out in (sell). */
  with: SwapWith;
  /** What the user types, in units of the coin they pay: "1.5". */
  amount: string;
  slippageBps?: number;
  /** The wallet that will sign. */
  taker: string;
}

/** A swap leg: the coin and a whole-unit amount such as "1.5". */
export interface SwapAmount {
  mint: string;
  amount: string;
  /** US dollars, from the router's price. Null when it gave none. */
  usd: number | null;
}

export interface SwapQuoteResponse {
  mint: string;
  side: SwapSide;
  /** Returned to the server with the signed transaction. */
  requestId: string;
  /** The unsigned transaction, base64. This is exactly what was simulated. */
  transaction: string;
  /** Pay and receive come from simulating the transaction, not from the quote alone. */
  pay: SwapAmount;
  receive: SwapAmount;
  /** The least the swap will pay out at the chosen slippage. */
  minimumReceive: string;
  /** SOL the wallet spends on fees and account rent. */
  networkCostSol: string;
  slippagePercent: number;
  priceImpactPercent: number | null;
  feePercent: number | null;
  /** How long the quote stays good, in seconds. */
  expiresIn: number;
  /** Null when the token could not be checked: the app says so and asks first. */
  safety: SafetyResponse | null;
  currency: string;
  rate: number;
  approximate: boolean;
  attribution: string;
}

export interface SwapSubmitRequest {
  /** The wallet-signed transaction, base64. */
  signedTransaction: string;
  requestId: string;
}

export interface SwapSubmitResponse {
  /** "unknown" means we could not tell: the transaction may still land. */
  status: 'success' | 'failed' | 'unknown';
  signature?: string;
  /** Plain words for the user. */
  message: string;
  /** Totals the chain reports, in whole units, when it landed. */
  spent?: string;
  received?: string;
}

/** "1.5" and 6 decimals gives 1500000n. Null for anything that isn't a plain positive amount. */
export function toBaseUnits(amount: string, decimals: number): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,18}))?$/.exec(amount.trim());
  if (!match) return null;
  const fraction = match[2] ?? '';
  if (fraction.length > decimals) return null;
  const units = BigInt(match[1]! + fraction.padEnd(decimals, '0'));
  return units > 0n ? units : null;
}

/** 1500000n and 6 decimals gives "1.5". */
export function fromBaseUnits(units: bigint, decimals: number): string {
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}
