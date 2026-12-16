import {
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
} from '@solana/kit';
import { createHash } from 'node:crypto';

import type { Cache } from '../cache';

/** Signed payments are only relayed if Wandapay built and checked them this recently. */
export const ISSUED_SECONDS = 5 * 60;

/**
 * Programs a wallet may add to a transaction before signing it: priority fees, and the Lighthouse
 * guard checks that make it fail if something unexpected happens. Neither can redirect a payment.
 */
const WALLET_ADDITIONS = new Set([
  'ComputeBudget111111111111111111111111111111',
  'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95',
]);

/**
 * A fingerprint of what the payment does: who signs, and every instruction's program, accounts and
 * data, in order. Wallet additions and the blockhash are left out. Null if unreadable.
 */
export function messageFingerprint(transaction: string): string | null {
  try {
    const decoded = getTransactionDecoder().decode(getBase64Encoder().encode(transaction));
    const message = getCompiledTransactionMessageDecoder().decode(decoded.messageBytes);
    if (message.version === 1) return null;
    const lookups = message.version === 0 ? (message.addressTableLookups ?? []) : [];
    // Accounts loaded from lookup tables come after the static ones: all writable, then readonly.
    const accounts: string[] = [
      ...message.staticAccounts,
      ...lookups.flatMap((table) =>
        table.writableIndexes.map((index) => `${table.lookupTableAddress}:${index}`),
      ),
      ...lookups.flatMap((table) =>
        table.readonlyIndexes.map((index) => `${table.lookupTableAddress}:${index}`),
      ),
    ];
    const account = (index: number) => {
      const found = accounts[index];
      if (found === undefined) throw new Error('unknown account');
      return found;
    };
    const instructions = message.instructions
      .map((instruction) => [
        account(instruction.programAddressIndex),
        (instruction.accountIndices ?? []).map(account),
        Buffer.from(instruction.data ?? []).toString('base64'),
      ])
      .filter(([program]) => !WALLET_ADDITIONS.has(program as string));
    const signers = message.staticAccounts.slice(0, message.header.numSignerAccounts);
    return createHash('sha256')
      .update(JSON.stringify([signers, instructions]))
      .digest('hex');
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
