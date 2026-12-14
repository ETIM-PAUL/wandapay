import { parseTokenInput } from '@wandapay/shared';

/**
 * What a scanned or typed string asks for. A "payment" is a Solana Pay request: paying it is a
 * later feature, so for now only the token it asks for can be checked.
 */
export type ScanInput =
  | { kind: 'token'; query: string }
  | { kind: 'payment'; query: string }
  | { kind: 'unknown'; message: string };

export function readScanInput(raw: string): ScanInput {
  const query = raw.trim();
  const isPayment = /^solana:/i.test(query);
  if (query && query.length <= 1024 && parseTokenInput(query)) {
    return { kind: isPayment ? 'payment' : 'token', query };
  }
  return {
    kind: 'unknown',
    message: isPayment
      ? "This is a payment link, and Wandapay can't pay from a scan yet."
      : "That doesn't name a Solana token.",
  };
}

/**
 * What the Markets box holds: nothing to search yet, a token named outright (an address or a
 * link), or words to search by.
 */
export type SearchInput = { kind: 'short' | 'direct' } | { kind: 'search'; query: string };

export function readSearchInput(raw: string): SearchInput {
  const value = raw.trim();
  if (parseTokenInput(value)?.kind === 'mint' || /^(https?|solana):/i.test(value)) {
    return { kind: 'direct' };
  }
  const query = value.replace(/^\$/, '');
  return query.length < 2 || query.length > 50 ? { kind: 'short' } : { kind: 'search', query };
}
