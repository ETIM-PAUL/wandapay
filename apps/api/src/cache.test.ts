import { describe, expect, it, vi } from 'vitest';

import { memoryCache, type RedisLike, redisCache } from './cache';

describe('memory cache', () => {
  it('forgets an entry after its TTL', async () => {
    let time = 0;
    const cache = memoryCache(() => time);
    await cache.set('a', { n: 1 }, 10);
    expect(await cache.get('a')).toEqual({ n: 1 });
    time = 10_000;
    expect(await cache.get('a')).toBeUndefined();
  });

  it('drops the oldest entry when full', async () => {
    const cache = memoryCache(() => 0, 2);
    await cache.set('a', 1, 10);
    await cache.set('b', 2, 10);
    await cache.set('c', 3, 10);
    expect(await cache.get('a')).toBeUndefined();
    expect(await cache.get('c')).toBe(3);
  });
});

describe('redis cache', () => {
  it('stores JSON with an expiry', async () => {
    const store = new Map<string, string>();
    const client: RedisLike = {
      get: async (key) => store.get(key) ?? null,
      set: vi.fn(async (key: string, value: string) => void store.set(key, value)),
      quit: async () => {},
    };
    const cache = redisCache(client, () => {});
    await cache.set('a', [1, 2], 30);
    expect(client.set).toHaveBeenCalledWith('a', '[1,2]', 'EX', 30);
    expect(await cache.get('a')).toEqual([1, 2]);
  });

  it('treats a Redis failure as a miss', async () => {
    const down = () => Promise.reject(new Error('down'));
    const onError = vi.fn();
    const cache = redisCache({ get: down, set: down, quit: down }, onError);
    await expect(cache.set('a', 1, 30)).resolves.toBeUndefined();
    await expect(cache.get('a')).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
