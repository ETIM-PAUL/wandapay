import type { RecurringPlan } from '@wandapay/shared';

import type { Cache } from '../cache';

const KEY = 'recurring:all';
const YEAR = 365 * 24 * 60 * 60;

export interface StoredPlan extends RecurringPlan {
  device: string;
  deviceToken: string;
}

/** Plans live in the cache as one list, like alerts. */
export function createPlanStore(cache: Cache) {
  let queue: Promise<unknown> = Promise.resolve();
  function change<T>(work: (all: StoredPlan[]) => { all: StoredPlan[]; result: T }): Promise<T> {
    const next = queue.then(async () => {
      const { all, result } = work((await cache.get<StoredPlan[]>(KEY)) ?? []);
      await cache.set(KEY, all, YEAR);
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  }
  return {
    all: async () => (await cache.get<StoredPlan[]>(KEY)) ?? [],
    add: (plan: StoredPlan) => change((all) => ({ all: [...all, plan], result: plan })),
    remove: (id: string, device: string) =>
      change((all) => {
        const kept = all.filter((plan) => !(plan.id === id && plan.device === device));
        return { all: kept, result: kept.length < all.length };
      }),
    removeDevice: (device: string) =>
      change((all) => ({ all: all.filter((plan) => plan.device !== device), result: undefined })),
    setNext: (id: string, nextAt: number) =>
      change((all) => ({
        all: all.map((plan) => (plan.id === id ? { ...plan, nextAt } : plan)),
        result: undefined,
      })),
  };
}

export type PlanStore = ReturnType<typeof createPlanStore>;
