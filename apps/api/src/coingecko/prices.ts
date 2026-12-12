import type { Cache } from '../cache';
import type { CoinGeckoClient } from './client';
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

/** A price as CoinGecko gave it. */
export interface RawPrice {
  price: number;
  change24h: number | null;
  updatedAt: number | null;
}

export type Quote = RawPrice & { stale: boolean };

/** The most addresses one onchain price call takes on the Demo plan. */
const TOKENS_PER_CALL = 30;

interface CachedPrice {
  /** Null for a coin or token CoinGecko does not know. */
  data: RawPrice | null;
  freshUntil: number;
}

interface TokenPriceResponse {
  data: {
    attributes: {
      token_prices?: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
      last_trade_timestamp?: Record<string, string | null>;
    };
  };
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
  /** Told what the app asks for, so live updates can follow it. */
  onCoins?: (ids: string[], currency: string) => void;
  onTokens?: (mints: string[]) => void;
}

export function createPriceService(options: PriceServiceOptions) {
  const { client, cache, usage, now = Date.now } = options;
  /** Fetches in progress, so a burst of requests for one coin costs one call. */
  const inFlight = new Map<string, Promise<CachedPrice>>();

  const coinKey = (currency: string, id: string) => `price:${currency.toLowerCase()}:${id}`;
  /** Onchain prices are in US dollars only. */
  const tokenKey = (mint: string) => `price:onchain:${mint}`;
  let knownCurrencies: string[] | undefined;

  async function store(key: string, data: RawPrice | null) {
    const ttl = data ? TTL_SECONDS.price : TTL_SECONDS.unknownCoin;
    const entry: CachedPrice = { data, freshUntil: now() + ttl * 1000 };
    await cache.set(key, entry, data ? TTL_SECONDS.stale : ttl);
    return entry;
  }

  async function fetchCoins(ids: string[], currency: string): Promise<Map<string, CachedPrice>> {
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
        return [id, await store(coinKey(currency, id), data)] as const;
      }),
    );
    return new Map(entries);
  }

  async function fetchTokens(mints: string[]): Promise<Map<string, CachedPrice>> {
    const entries = new Map<string, CachedPrice>();
    for (let at = 0; at < mints.length; at += TOKENS_PER_CALL) {
      const chunk = mints.slice(at, at + TOKENS_PER_CALL);
      const { data } = await client.get<TokenPriceResponse>(
        `/onchain/simple/networks/solana/token_price/${chunk.join(',')}`,
        { include_24hr_price_change: 'true' },
      );
      const { token_prices, h24_price_change_percentage, last_trade_timestamp } = data.attributes;
      for (const mint of chunk) {
        const price = Number(token_prices?.[mint] ?? NaN);
        const change = Number(h24_price_change_percentage?.[mint] ?? NaN);
        const at = Number(last_trade_timestamp?.[mint] ?? NaN);
        const row = Number.isFinite(price)
          ? {
              price,
              change24h: Number.isFinite(change) ? change : null,
              updatedAt: Number.isFinite(at) ? at : null,
            }
          : null;
        entries.set(mint, await store(tokenKey(mint), row));
      }
    }
    return entries;
  }

  /** Answers from the cache, and fetches whatever is due in one batch. */
  async function cachedBatch(
    ids: string[],
    keyFor: (id: string) => string,
    fetchBatch: (ids: string[]) => Promise<Map<string, CachedPrice>>,
  ): Promise<Record<string, Quote>> {
    const unique = [...new Set(ids)];
    const cached = new Map<string, CachedPrice>();
    await Promise.all(
      unique.map(async (id) => {
        const entry = await cache.get<CachedPrice>(keyFor(id));
        if (entry) cached.set(id, entry);
      }),
    );

    const due = unique.filter((id) => (cached.get(id)?.freshUntil ?? 0) <= now());
    usage.add('cacheHits', unique.length - due.length);
    usage.add('cacheMisses', due.length);

    const missing = due.filter((id) => !inFlight.has(keyFor(id)));
    if (missing.length > 0) {
      const batch = fetchBatch(missing);
      for (const id of missing) {
        const key = keyFor(id);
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
          fetched.set(id, await inFlight.get(keyFor(id))!);
        } catch (error) {
          failure = error;
        }
      }),
    );

    const quotes: Record<string, Quote> = {};
    for (const id of unique) {
      const fresh = fetched.get(id);
      const entry = fresh ?? cached.get(id);
      // A due price that could not be refreshed, and was never seen, has nothing to show.
      if (!entry) throw failure;
      if (entry.data) {
        quotes[id] = { ...entry.data, stale: !fresh && entry.freshUntil <= now() };
      }
    }
    return quotes;
  }

  return {
    /** Whether CoinGecko quotes coins in this currency. */
    async supports(currency: string): Promise<boolean> {
      let supported = await cache.get<string[]>('currencies');
      if (!supported) {
        try {
          supported = await client.get<string[]>('/simple/supported_vs_currencies', {});
          await cache.set('currencies', supported, TTL_SECONDS.supportedCurrencies);
        } catch (error) {
          // The list hardly changes, so the last one we saw will do.
          if (!knownCurrencies) throw error;
          supported = knownCurrencies;
        }
      }
      knownCurrencies = supported;
      return supported.includes(currency.toLowerCase());
    },

    /** Listed coins, by CoinGecko ID, in a currency CoinGecko supports. */
    async coins(ids: string[], currency: string): Promise<Record<string, Quote>> {
      if (ids.length === 0) return {};
      options.onCoins?.(ids, currency);
      return cachedBatch(
        ids,
        (id) => coinKey(currency, id),
        (due) => fetchCoins(due, currency),
      );
    },

    /** Any Solana token, by address, in US dollars. Needs an API key. */
    async tokens(mints: string[]): Promise<Record<string, Quote>> {
      if (mints.length === 0) return {};
      options.onTokens?.(mints);
      return cachedBatch(mints, tokenKey, fetchTokens);
    },

    /** Prices pushed by the WebSocket; they are as good as fetched ones. */
    async recordCoin(id: string, currency: string, data: RawPrice) {
      usage.add('streamUpdates');
      await store(coinKey(currency, id), data);
    },
    async recordToken(mint: string, data: RawPrice) {
      usage.add('streamUpdates');
      await store(tokenKey(mint), data);
    },
  };
}

export type PriceService = ReturnType<typeof createPriceService>;
