import { isSolanaAddress } from '@wandapay/shared';

export interface SwapLink {
  mint: string;
  side: 'buy' | 'sell';
}

/** Reads what an alert notification carries. Null for anything else, so a stray push opens nothing. */
export function swapLinkFrom(data: unknown): SwapLink | null {
  if (typeof data !== 'object' || data === null) return null;
  const { mint, side } = data as Record<string, unknown>;
  if (typeof mint !== 'string' || !isSolanaAddress(mint)) return null;
  return { mint, side: side === 'sell' ? 'sell' : 'buy' };
}
