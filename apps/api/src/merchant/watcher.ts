import { CHARGE_LIFETIME_HOURS, fromBaseUnits, USDC_MINT } from '@wandapay/shared';

import type { Notifier } from '../alerts/push';
import type { Rpc } from '../wallet/rpc';
import type { ChargeStore, StoredCharge } from './store';

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

interface ParsedTransaction {
  blockTime?: number | null;
  meta: {
    err: unknown;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
}

/** USDC the shop's wallet gained in a transaction, in smallest units. */
export function usdcGained(transaction: ParsedTransaction, payout: string): bigint {
  const meta = transaction.meta;
  if (!meta || meta.err) return 0n;
  const sum = (entries: TokenBalance[] | undefined) =>
    (entries ?? [])
      .filter((entry) => entry.owner === payout && entry.mint === USDC_MINT)
      .reduce((total, entry) => total + BigInt(entry.uiTokenAmount.amount), 0n);
  return sum(meta.postTokenBalances) - sum(meta.preTokenBalances);
}

export interface WatcherOptions {
  store: ChargeStore;
  rpc: Rpc;
  notifier: Notifier;
  now?: () => number;
  onError?: (error: unknown) => void;
}

const money = (charge: StoredCharge) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: charge.fiat.currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: charge.fiat.amount % 1 === 0 ? 0 : 2,
  }).format(charge.fiat.amount);

/**
 * Looks for each open charge's payment. A Solana Pay payer puts the charge's reference in the
 * transaction, so finding a transaction with it, that paid the shop's wallet in full, is proof.
 */
export function createChargeWatcher(options: WatcherOptions) {
  const { store, rpc, notifier } = options;
  const now = options.now ?? Date.now;
  const onError = options.onError ?? (() => undefined);
  let running = false;

  async function inspect(charge: StoredCharge): Promise<boolean> {
    const found = await rpc<{ signature: string; err: unknown }[]>('getSignaturesForAddress', [
      charge.reference,
      { limit: 5, commitment: 'confirmed' },
    ]);
    for (const entry of found) {
      if (entry.err) continue;
      const transaction = await rpc<ParsedTransaction | null>('getTransaction', [
        entry.signature,
        { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
      ]);
      if (!transaction) continue;
      // A reference is random per charge, so no older payment can carry it. Still, a charge must
      // never be settled by a payment made before it existed.
      if (transaction.blockTime && transaction.blockTime * 1000 < charge.createdAt - 60_000)
        continue;
      // One payment settles one charge: a transaction naming two references pays only once.
      const reused = (await store.all()).some(
        (other) => other.id !== charge.id && other.signature === entry.signature,
      );
      if (reused) continue;
      const gained = usdcGained(transaction, charge.payout);
      // Short of the price: this is some other payment, or a partial one. It does not count.
      if (gained < BigInt(charge.minUnits)) continue;

      await store.markPaid(charge.id, now(), entry.signature, fromBaseUnits(gained, 6));
      await notifier.send({
        token: charge.deviceToken,
        title: 'Payment received',
        body: `${money(charge)} received${charge.label ? ` · ${charge.label}` : ''}`,
        data: { kind: 'sale', chargeId: charge.id },
      });
      return true;
    }
    return false;
  }

  return {
    /** One pass over every open charge. Returns how many were found paid. */
    async check(): Promise<number> {
      if (running) return 0;
      running = true;
      try {
        const cutoff = now() - CHARGE_LIFETIME_HOURS * 60 * 60 * 1000;
        const open = (await store.all()).filter(
          (charge) => charge.paidAt === undefined && charge.createdAt > cutoff,
        );
        let paid = 0;
        for (const charge of open) {
          try {
            if (await inspect(charge)) paid++;
          } catch (error) {
            // One slow lookup must not hold up the others.
            onError(error);
          }
        }
        return paid;
      } catch (error) {
        onError(error);
        return 0;
      } finally {
        running = false;
      }
    },
  };
}

export type ChargeWatcher = ReturnType<typeof createChargeWatcher>;
