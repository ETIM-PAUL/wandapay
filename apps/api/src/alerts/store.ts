import type { Alert } from '@wandapay/shared';
import { createHash } from 'node:crypto';

import type { Cache } from '../cache';

const KEY = 'alerts:all';
const YEAR = 365 * 24 * 60 * 60;

export interface StoredAlert extends Alert {
  /** A hash of the push token: enough to find a phone's alerts. */
  device: string;
  deviceToken: string;
}

export const deviceKey = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Alerts live in the cache as one list. That is plenty for one server and a few thousand
 * alerts, and it survives restarts when Redis is set. Move it to a database before it grows.
 */
export function createAlertStore(cache: Cache) {
  let queue: Promise<unknown> = Promise.resolve();
  /** Changes run one at a time so two requests can't overwrite each other. */
  function change<T>(work: (all: StoredAlert[]) => { all: StoredAlert[]; result: T }): Promise<T> {
    const next = queue.then(async () => {
      const entry = await cache.get<StoredAlert[]>(KEY);
      const { all, result } = work(entry ?? []);
      await cache.set(KEY, all, YEAR);
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  }

  return {
    async all(): Promise<StoredAlert[]> {
      return (await cache.get<StoredAlert[]>(KEY)) ?? [];
    },
    add: (alert: StoredAlert) => change((all) => ({ all: [...all, alert], result: alert })),
    remove: (id: string, device: string) =>
      change((all) => {
        const kept = all.filter((alert) => !(alert.id === id && alert.device === device));
        return { all: kept, result: kept.length < all.length };
      }),
    removeDevice: (device: string) =>
      change((all) => ({
        all: all.filter((alert) => alert.device !== device),
        result: undefined,
      })),
    markFired: (id: string, at: number) =>
      change((all) => ({
        all: all.map((alert) => (alert.id === id ? { ...alert, firedAt: at } : alert)),
        result: undefined,
      })),
  };
}

export type AlertStore = ReturnType<typeof createAlertStore>;
