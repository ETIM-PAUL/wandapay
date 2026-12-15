import { getBase64Encoder, getTransactionDecoder } from '@solana/kit';
import { createHash } from 'node:crypto';

import type { Cache } from '../cache';

/** Signed payments are only relayed if Wandapay built and checked them this recently. */
export const ISSUED_SECONDS = 5 * 60;

/** A fingerprint of what the wallet signs: the message, not the signatures. Null if unreadable. */
export function messageFingerprint(transaction: string): string | null {
  try {
    const decoded = getTransactionDecoder().decode(getBase64Encoder().encode(transaction));
    return createHash('sha256').update(new Uint8Array(decoded.messageBytes)).digest('hex');
  } catch {
    return null;
  }
}

export function createIssuedLedger(cache: Cache) {
  return {
    async remember(transaction: string): Promise<void> {
      const key = messageFingerprint(transaction);
      if (key) await cache.set(`pay:issued:${key}`, 1, ISSUED_SECONDS);
    },
    async has(signedTransaction: string): Promise<boolean> {
      const key = messageFingerprint(signedTransaction);
      return key !== null && (await cache.get(`pay:issued:${key}`)) !== undefined;
    },
  };
}

export type IssuedLedger = ReturnType<typeof createIssuedLedger>;
