import type { Notifier } from '../alerts/push';
import type { PlanStore } from './store';

const DAY = 86_400_000;

export function createPlanWorker(options: {
  store: PlanStore;
  notifier: Notifier;
  /** Formats the amount in the owner's currency; falls back to dollars. */
  now?: () => number;
  onError?: (error: unknown) => void;
}) {
  const { store, notifier } = options;
  const now = options.now ?? Date.now;
  let running = false;
  return {
    /**
     * Reminds the owner of each plan that is due. It never trades: the phone opens the swap
     * screen with the token ready, and the owner reviews and signs it.
     */
    async check(): Promise<number> {
      if (running || !notifier.configured) return 0;
      running = true;
      let sent = 0;
      try {
        for (const plan of await store.all()) {
          if (plan.nextAt > now()) continue;
          const result = await notifier.send({
            token: plan.deviceToken,
            title: `Time to buy ${plan.symbol}`,
            body: `Your recurring buy is ready: about $${plan.amountUsd.toFixed(2)}. Tap to review.`,
            data: { kind: 'recurring', mint: plan.mint, side: 'buy' },
          });
          if (result === 'gone') {
            await store.removeDevice(plan.device);
            continue;
          }
          if (result !== 'sent') continue;
          // Skip any reminders missed while the server was off, so one never piles up on another.
          let next = plan.nextAt;
          while (next <= now()) next += plan.everyDays * DAY;
          await store.setNext(plan.id, next);
          sent++;
        }
        return sent;
      } catch (error) {
        options.onError?.(error);
        return sent;
      } finally {
        running = false;
      }
    },
  };
}
