import { SOL_MINT, type SwapQuoteResponse, USDC_MINT } from '@wandapay/shared';

/**
 * Whether the user must tick a box before signing. Buying a token the check calls caution or
 * risky, or one it could not check at all, needs a deliberate yes. Selling never does: getting
 * out of a bad token is the thing to make easy.
 */
export function needsAcknowledgement(quote: SwapQuoteResponse): boolean {
  if (quote.side === 'sell') return false;
  if (!quote.safety) return !isMajorCoin(quote);
  return quote.safety.verdict !== 'safe';
}

/** SOL and USDC are never checked, as everything else is priced in them. */
function isMajorCoin(quote: SwapQuoteResponse): boolean {
  return quote.mint === SOL_MINT || quote.mint === USDC_MINT;
}

/** Seconds left on a quote taken at `takenAt`, never below zero. */
export function secondsLeft(
  quote: Pick<SwapQuoteResponse, 'expiresIn'>,
  takenAt: number,
  now: number,
) {
  return Math.max(0, Math.ceil(quote.expiresIn - (now - takenAt) / 1000));
}

/** What to say when the quote could not be had, using the API's own words when it gave any. */
export function quoteProblem(reason: string | undefined): string {
  return reason ?? 'We could not get a quote. Check your connection and try again.';
}

/** The part of a payment quote that decides whether the payer must tick a box. */
export interface PayReview {
  pay: { mint: string };
  safety: { verdict: string } | null;
}

/** Paying with a token that is not SOL or USDC needs a deliberate yes unless it checked out safe. */
export function needsPayAcknowledgement(quote: PayReview): boolean {
  if (quote.pay.mint === SOL_MINT || quote.pay.mint === USDC_MINT) return false;
  return !quote.safety || quote.safety.verdict !== 'safe';
}
