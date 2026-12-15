import type { Charge } from '@wandapay/shared';

import type { Cache } from '../cache';

const KEY = 'merchant:charges';
const WEEK = 7 * 24 * 60 * 60;

export interface StoredCharge extends Charge {
  device: string;
  deviceToken: string;
  payout: string;
  /** The least USDC, in smallest units, that counts as paid in full. */
  minUnits: string;
}

/** Charges live in the cache as one list, like alerts: fine for one server, a database later. */
export function createChargeStore(cache: Cache) {
  let queue: Promise<unknown> = Promise.resolve();
  function change<T>(
    work: (all: StoredCharge[]) => { all: StoredCharge[]; result: T },
  ): Promise<T> {
    const next = queue.then(async () => {
      const { all, result } = work((await cache.get<StoredCharge[]>(KEY)) ?? []);
      // Old charges are dropped so the list stays small.
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      await cache.set(
        KEY,
        all.filter((charge) => charge.createdAt > cutoff),
        WEEK * 5,
      );
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  }

  return {
    async all(): Promise<StoredCharge[]> {
      return (await cache.get<StoredCharge[]>(KEY)) ?? [];
    },
    add: (charge: StoredCharge) => change((all) => ({ all: [...all, charge], result: charge })),
    markPaid: (id: string, paidAt: number, signature: string, receivedUsdc: string) =>
      change((all) => ({
        all: all.map((charge) =>
          charge.id === id && charge.paidAt === undefined
            ? { ...charge, paidAt, signature, receivedUsdc }
            : charge,
        ),
        result: undefined,
      })),
  };
}

export type ChargeStore = ReturnType<typeof createChargeStore>;
