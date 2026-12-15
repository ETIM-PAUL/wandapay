import type { Cache } from './cache';

/**
 * Answers from the cache, or loads once and keeps the answer. Requests for the same key that
 * arrive while a load is running share it, so a burst of users opening one token costs one
 * CoinGecko call, not one each. A failed load is not kept: the next request tries again.
 */
export function createRemember(cache: Cache) {
  const loading = new Map<string, Promise<unknown>>();
  return async function remember<T>(
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const entry = await cache.get<{ value: T }>(key);
    if (entry) return entry.value;
    let pending = loading.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = load()
        .then(async (value) => {
          await cache.set(key, { value }, ttlSeconds);
          return value;
        })
        .finally(() => loading.delete(key));
      loading.set(key, pending);
    }
    return pending;
  };
}
