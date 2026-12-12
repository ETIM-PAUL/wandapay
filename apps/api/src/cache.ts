/** A small JSON cache. Entries disappear after their TTL. */
export interface Cache {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  close(): Promise<void>;
}

/** Used when no REDIS_URL is set. Holds at most `maxEntries`, dropping the oldest first. */
export function memoryCache(now: () => number = Date.now, maxEntries = 10_000): Cache {
  const entries = new Map<string, { value: unknown; expiresAt: number }>();
  return {
    async get<T>(key: string) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value as T;
    },
    async set(key, value, ttlSeconds) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: now() + ttlSeconds * 1000 });
      if (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest !== undefined) entries.delete(oldest);
      }
    },
    async close() {
      entries.clear();
    },
  };
}

/** The part of a Redis client the cache needs. */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', ttlSeconds: number): Promise<unknown>;
  quit(): Promise<unknown>;
}

/** A Redis failure is a cache miss, never a failed request. */
export function redisCache(client: RedisLike, onError: (error: unknown) => void): Cache {
  return {
    async get<T>(key: string) {
      try {
        const raw = await client.get(key);
        return raw === null ? undefined : (JSON.parse(raw) as T);
      } catch (error) {
        onError(error);
        return undefined;
      }
    },
    async set(key, value, ttlSeconds) {
      try {
        await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      } catch (error) {
        onError(error);
      }
    },
    async close() {
      await client.quit().catch(onError);
    },
  };
}
