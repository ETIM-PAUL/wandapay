import { type CoinPrice, SOL_COIN_ID, SOL_MINT } from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import { type PriceService, type Quote, UnsupportedCurrencyError } from '../coingecko/prices';
import type { CoinList } from '../tokens/coin-list';
import type { FxRates } from './fx';

/** How long CoinGecko's own exchange rates are reused, in seconds. */
const RATES_TTL_SECONDS = 5 * 60;

export interface LocalPriceOptions {
  prices: PriceService;
  fx: FxRates;
  coinList: CoinList;
  client: CoinGeckoClient;
  cache: Cache;
  /** True with a demo or paid key: unlisted tokens need the onchain endpoints. */
  onchain: boolean;
}

export interface PriceRequest {
  /** CoinGecko coin IDs. */
  ids?: string[];
  /** Solana token addresses. */
  mints?: string[];
}

/**
 * The one way to price anything in the user's currency. Every feature that shows or charges a
 * local amount goes through here.
 */
export function createLocalPrices(options: LocalPriceOptions) {
  const { prices, fx, coinList, client, cache, onchain } = options;

  /** CoinGecko's own rate from dollars, or undefined when it has none. */
  async function coinGeckoRate(currency: string): Promise<number | undefined> {
    let rates = await cache.get<Record<string, { value: number }>>('rates');
    if (!rates) {
      try {
        const response = await client.get<{ rates: Record<string, { value: number }> }>(
          '/exchange_rates',
          {},
        );
        rates = response.rates;
        await cache.set('rates', rates, RATES_TTL_SECONDS);
      } catch (error) {
        if (error instanceof CoinGeckoError) return undefined;
        throw error;
      }
    }
    // Both rates are per bitcoin, so their ratio is per dollar.
    const local = rates[currency.toLowerCase()]?.value;
    const usd = rates.usd?.value;
    return local && usd ? local / usd : undefined;
  }

  /** How to turn dollars into the currency, and whether that is only approximate. */
  async function fromUsd(currency: string, supported: boolean) {
    if (currency === 'USD') return { rate: 1, approximate: false };
    const official = supported ? await coinGeckoRate(currency) : undefined;
    if (official) return { rate: official, approximate: false };
    const separate = await fx.perUsd(currency);
    if (!separate) throw new UnsupportedCurrencyError(currency);
    return { rate: separate, approximate: true };
  }

  const convert = (quote: Quote, rate: number, approximate: boolean): CoinPrice => ({
    ...quote,
    price: quote.price * rate,
    approximate,
  });

  return {
    /** For amounts that arrive in dollars, such as liquidity and chart candles. */
    async usdRate(currency: string) {
      const supported = await prices.supports(currency);
      return { currency, ...(await fromUsd(currency, supported)) };
    },

    async get(request: PriceRequest, currency: string): Promise<Record<string, CoinPrice>> {
      const supported = await prices.supports(currency);

      // Listed tokens are priced as coins, which works without a key; the rest go onchain.
      const coinIdFor = new Map<string, string>((request.ids ?? []).map((id) => [id, id]));
      const unlisted: string[] = [];
      if (request.mints?.length) {
        const list = await coinList.get();
        for (const mint of request.mints) {
          const coinId = mint === SOL_MINT ? SOL_COIN_ID : list.byMint.get(mint)?.coinId;
          if (coinId) coinIdFor.set(mint, coinId);
          else if (onchain) unlisted.push(mint);
        }
      }

      const result: Record<string, CoinPrice> = {};
      if (coinIdFor.size > 0) {
        // Coins come straight in the user's currency when CoinGecko has it.
        const direct = supported ? { rate: 1, approximate: false } : await fromUsd(currency, false);
        const quotes = await prices.coins([...coinIdFor.values()], supported ? currency : 'USD');
        for (const [key, coinId] of coinIdFor) {
          const quote = quotes[coinId];
          if (quote) result[key] = convert(quote, direct.rate, direct.approximate);
        }
      }
      if (unlisted.length > 0) {
        const { rate, approximate } = await fromUsd(currency, supported);
        for (const [mint, quote] of Object.entries(await prices.tokens(unlisted))) {
          result[mint] = convert(quote, rate, approximate);
        }
      }
      return result;
    },
  };
}

export type LocalPrices = ReturnType<typeof createLocalPrices>;
