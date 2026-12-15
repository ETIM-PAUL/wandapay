import { type AlertPush, describeAlert } from '@wandapay/shared';

import { reading, type Snapshot, triggered } from './evaluate';
import type { Notifier } from './push';
import type { AlertStore, StoredAlert } from './store';

export interface WorkerOptions {
  store: AlertStore;
  notifier: Notifier;
  /** Current dollar prices by mint. */
  prices: (mints: string[]) => Promise<Record<string, { price: number } | undefined>>;
  liquidity: (mint: string) => Promise<number | null>;
  top10: (mint: string) => Promise<number | null>;
  now?: () => number;
  onError?: (error: unknown) => void;
}

/** A fired alert is kept this long so the app can show it, then dropped. */
const KEEP_FIRED_MS = 7 * 24 * 60 * 60 * 1000;

export function createAlertWorker(options: WorkerOptions) {
  const { store, notifier, prices, liquidity, top10 } = options;
  const now = options.now ?? Date.now;
  const onError = options.onError ?? (() => undefined);
  let running = false;

  /** Reads only what the waiting alerts need. */
  async function snapshots(alerts: StoredAlert[]): Promise<Map<string, Snapshot>> {
    const mints = [...new Set(alerts.map((alert) => alert.mint))];
    const needs = (mint: string, kinds: string[]) =>
      alerts.some((alert) => alert.mint === mint && kinds.includes(alert.kind));
    const priced = mints.filter((mint) => needs(mint, ['price_above', 'price_below']));
    const quotes = priced.length > 0 ? await prices(priced).catch(() => ({})) : {};

    const result = new Map<string, Snapshot>();
    await Promise.all(
      mints.map(async (mint) => {
        const [liquidityUsd, top10Percent] = await Promise.all([
          needs(mint, ['liquidity_below']) ? liquidity(mint).catch(() => null) : null,
          needs(mint, ['holders_above']) ? top10(mint).catch(() => null) : null,
        ]);
        result.set(mint, {
          priceUsd: (quotes as Record<string, { price: number } | undefined>)[mint]?.price ?? null,
          liquidityUsd,
          top10Percent,
        });
      }),
    );
    return result;
  }

  return {
    /** One pass over every waiting alert. Returns how many went off. */
    async check(): Promise<number> {
      if (running) return 0;
      running = true;
      try {
        const all = await store.all();
        const waiting = all.filter((alert) => alert.firedAt === undefined);
        if (waiting.length === 0) return 0;
        const known = await snapshots(waiting);

        let fired = 0;
        for (const alert of waiting) {
          const snapshot = known.get(alert.mint);
          if (!snapshot || !triggered(alert, snapshot)) continue;
          const push: AlertPush = {
            alertId: alert.id,
            mint: alert.mint,
            side:
              alert.kind === 'price_above' ? 'sell' : alert.kind === 'price_below' ? 'buy' : 'sell',
          };
          const result = await notifier.send({
            token: alert.deviceToken,
            title: `${alert.symbol.toUpperCase()} alert`,
            body: `${describeAlert(alert)}. Now ${reading(alert, snapshot)}. Tap to swap.`,
            data: { ...push },
          });
          if (result === 'gone') {
            await store.removeDevice(alert.device);
          } else if (result === 'sent' || !notifier.configured) {
            // Without push credentials the alert still shows as fired in the app.
            await store.markFired(alert.id, now());
            fired++;
          }
        }

        // Old fired alerts are cleared out so the list does not grow for ever.
        const stale = all.filter(
          (alert) => alert.firedAt !== undefined && now() - alert.firedAt > KEEP_FIRED_MS,
        );
        for (const alert of stale) await store.remove(alert.id, alert.device);
        return fired;
      } catch (error) {
        onError(error);
        return 0;
      } finally {
        running = false;
      }
    },
  };
}

export type AlertWorker = ReturnType<typeof createAlertWorker>;
