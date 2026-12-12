import type { CoinPrice } from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from './client';
import type { Usage } from './usage';

/** How long each kind of data counts as current, in seconds. Later phases add rows. */
export const TTL_SECONDS = {
  price: 60,
  /** IDs CoinGecko does not know: don't ask again for a while. */
  unknownCoin: 10 * 60,
  supportedCurrencies: 24 * 60 * 60,
  /** How long an old price is kept to serve when CoinGecko can't be reached. */
  stale: 15 * 60,
};

interface CachedPrice {
  /** Null for an ID CoinGecko does not know. */
  data: Omit<CoinPrice, 'stale'> | null;
  freshUntil: number;
}

type SimplePriceResponse = Record<string, Record<string, number | null> | undefined>;

export class UnsupportedCurrencyError extends Error {
  constructor(readonly currency: string) {
    super(`CoinGecko has no prices in ${currency}`);
  }
}

export interface PriceServiceOptions {
  client: CoinGeckoClient;
  cache: Cache;
  usage: Usage;
  now?: () => number;
  /** Told about every coin and currency the app asks for, so live updates can follow them. */
  onRequested?: (ids: string[], currency: string) => void;
}

export function createPriceService(options: PriceServiceOptions) {
  const { client, cache, usage, now = Date.now } = options;
  /** Fetches in progress, so a burst of requests for one coin costs one call. */
  const inFlight = new Map<string, Promise<CachedPrice>>();

  const keyFor = (id: string, currency: string) => `price:${currency.toLowerCase()}:${id}`;

  async function store(id: string, currency: string, data: CachedPrice['data']) {
    const ttl = data ? TTL_SECONDS.price : TTL_SECONDS.unknownCoin;
    const entry: CachedPrice = { data, freshUntil: now() + ttl * 1000 };
    await cache.set(keyFor(id, currency), entry, data ? TTL_SECONDS.stale : ttl);
    return entry;
  }

  /** Throws when CoinGecko has no prices in this currency. */
  async function checkCurrency(currency: string) {
    const code = currency.toLowerCase();
    let supported = await cache.get<string[]>('currencies');
    if (!supported) {
      try {
        supported = await client.get<string[]>('/simple/supported_vs_currencies', {});
        await cache.set('currencies', supported, TTL_SECONDS.supportedCurrencies);
      } catch (error) {
        // Not knowing the list is no reason to fail: the price call will tell.
        if (error instanceof CoinGeckoError) return;
        throw error;
      }
    }
    if (!supported.includes(code)) throw new UnsupportedCurrencyError(currency);
  }

  async function fetchPrices(ids: string[], currency: string): Promise<Map<string, CachedPrice>> {
    const code = currency.toLowerCase();
    const response = await client.get<SimplePriceResponse>('/simple/price', {
      ids: ids.join(','),
      vs_currencies: code,
      include_24hr_change: 'true',
      include_last_updated_at: 'true',
    });
    const entries = await Promise.all(
      ids.map(async (id) => {
        const row = response[id];
        const price = row?.[code];
        const data =
          typeof price === 'number'
            ? {
                price,
                change24h: row?.[`${code}_24h_change`] ?? null,
                updatedAt: row?.last_updated_at ?? null,
              }
            : null;
        return [id, await store(id, currency, data)] as const;
      }),
    );
    return new Map(entries);
  }

  return {
    async get(ids: string[], currency: string): Promise<Record<string, CoinPrice>> {
      await checkCurrency(currency);
      options.onRequested?.(ids, currency);

      const unique = [...new Set(ids)];
      const cached = new Map<string, CachedPrice>();
      await Promise.all(
        unique.map(async (id) => {
          const entry = await cache.get<CachedPrice>(keyFor(id, currency));
          if (entry) cached.set(id, entry);
        }),
      );

      const due = unique.filter((id) => (cached.get(id)?.freshUntil ?? 0) <= now());
      usage.add('cacheHits', unique.length - due.length);
      usage.add('cacheMisses', due.length);

      const missing = due.filter((id) => !inFlight.has(keyFor(id, currency)));
      if (missing.length > 0) {
        const batch = fetchPrices(missing, currency);
        for (const id of missing) {
          const key = keyFor(id, currency);
          const one = batch.then((entries) => entries.get(id)!);
          inFlight.set(key, one);
          void one.catch(() => {}).finally(() => inFlight.delete(key));
        }
      }

      const fetched = new Map<string, CachedPrice>();
      let failure: unknown;
      await Promise.all(
        due.map(async (id) => {
          try {
            fetched.set(id, await inFlight.get(keyFor(id, currency))!);
          } catch (error) {
            failure = error;
          }
        }),
      );

      const prices: Record<string, CoinPrice> = {};
      for (const id of unique) {
        const fresh = fetched.get(id);
        const entry = fresh ?? cached.get(id);
        // A due price that could not be refreshed, and was never seen, has nothing to show.
        if (!entry) throw failure;
        if (entry.data) {
          prices[id] = { ...entry.data, stale: !fresh && entry.freshUntil <= now() };
        }
      }
      return prices;
    },

    /** A price pushed by the WebSocket; it is as good as a fetched one. */
    async record(id: string, currency: string, data: Omit<CoinPrice, 'stale'>) {
      usage.add('streamUpdates');
      await store(id, currency.toUpperCase(), data);
    },
  };
}

export type PriceService = ReturnType<typeof createPriceService>;
