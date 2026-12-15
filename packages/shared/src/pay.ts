import type { SafetyResponse } from './safety';

export interface PayQuoteRequest {
  /** The scanned Solana Pay link. */
  request: string;
  /** The token the payer chose to pay with: USDC pays directly, anything else is swapped. */
  payWith: string;
  /** The payer's wallet. */
  taker: string;
  slippageBps?: number;
}

export interface PayQuoteResponse {
  /** The unsigned transaction, base64: the swap (if any) and the transfer in one. */
  transaction: string;
  /** What the payer spends. */
  pay: { mint: string; amount: string; usd: number | null };
  /** Exactly what lands at the shop, in USDC. */
  merchantReceives: string;
  /** Spare USDC the swap should leave with the payer, at the least. */
  changeUsdc: string;
  recipient: string;
  label: string | null;
  message: string | null;
  /** The price in the shop's currency, when the link gave one. */
  fiat: { currency: string; amount: number } | null;
  networkCostSol: string;
  slippagePercent: number;
  /** Seconds the quote is locked for. */
  expiresIn: number;
  /** Null when paying with USDC or SOL, or when the token could not be checked. */
  safety: SafetyResponse | null;
  currency: string;
  rate: number;
  approximate: boolean;
  attribution: string;
}

export interface PayOption {
  mint: string;
  symbol: string | null;
  /** How much to pay, in whole units of the token. */
  amount: string;
  usd: number;
  change24h: number | null;
  /** Why this token is offered, in words for the user. */
  reason: string;
}

export interface PayOptionsResponse {
  /** Best first. USDC is always last: it pays with no swap. */
  options: PayOption[];
  suggested: string | null;
  currency: string;
  rate: number;
  approximate: boolean;
  attribution: string;
}

export interface PaySubmitRequest {
  signedTransaction: string;
}

/** The longest a payment quote stays locked. */
export const PAY_QUOTE_SECONDS = 30;
