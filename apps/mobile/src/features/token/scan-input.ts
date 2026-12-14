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
