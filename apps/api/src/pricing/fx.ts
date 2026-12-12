import type { Cache } from '../cache';

/**
 * Exchange rates from US dollars, for currencies CoinGecko does not quote. The source is the
 * free, keyless, public domain currency-api (github.com/fawazahmed0/exchange-api), updated daily.
 */
const SOURCES = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
  'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
];

export const FX_TTL_SECONDS = {
  fresh: 6 * 60 * 60,
  /** A two-day-old rate still beats no price; it is marked approximate either way. */
  stale: 48 * 60 * 60,
};

interface CachedRates {
  rates: Record<string, number>;
  freshUntil: number;
}

export function createFxRates(options: { cache: Cache; fetch?: typeof fetch; now?: () => number }) {
  const { cache, now = Date.now } = options;
  const doFetch = options.fetch ?? fetch;
  let loading: Promise<CachedRates | undefined> | undefined;

  async function load(): Promise<CachedRates | undefined> {
    for (const url of SOURCES) {
      try {
        const response = await doFetch(url, { signal: AbortSignal.timeout(5_000) });
        if (!response.ok) continue;
        const body = (await response.json()) as { usd?: Record<string, number> };
        if (!body.usd) continue;
        const entry = { rates: body.usd, freshUntil: now() + FX_TTL_SECONDS.fresh * 1000 };
        await cache.set('fx:usd', entry, FX_TTL_SECONDS.stale);
        return entry;
      } catch {
        // Try the next source.
      }
    }
    return undefined;
  }

  return {
    /** How many units of `currency` one US dollar buys, or undefined when nobody can say. */
    async perUsd(currency: string): Promise<number | undefined> {
      let entry = await cache.get<CachedRates>('fx:usd');
      if (!entry || entry.freshUntil <= now()) {
        loading ??= load().finally(() => (loading = undefined));
        entry = (await loading) ?? entry;
      }
      const rate = entry?.rates[currency.toLowerCase()];
      return typeof rate === 'number' && rate > 0 ? rate : undefined;
    },
  };
}

export type FxRates = ReturnType<typeof createFxRates>;
