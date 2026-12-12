import { SOL_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createCoinGeckoClient } from '../coingecko/client';
import { createPriceService, UnsupportedCurrencyError } from '../coingecko/prices';
import { createUsage } from '../coingecko/usage';
import { createCoinList } from '../tokens/coin-list';
import { createFxRates } from './fx';
import { createLocalPrices } from './local-price';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const UNLISTED = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

function setup({ onchain = true, fxDown = false } = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(String(input));
    if (url.host !== 'api.coingecko.com') {
      return fxDown
        ? new Response('', { status: 500 })
        : Response.json({ usd: { ghs: 12, ngn: 9999 } });
    }
    const path = url.pathname;
    if (path.endsWith('supported_vs_currencies')) return Response.json(['usd', 'ngn']);
    if (path.endsWith('exchange_rates')) {
      return Response.json({ rates: { usd: { value: 100 }, ngn: { value: 150_000 } } });
    }
    if (path.endsWith('coins/list')) {
      return Response.json([
        { id: 'bonk', symbol: 'bonk', name: 'Bonk', platforms: { solana: BONK } },
      ]);
    }
    if (path.includes('token_price')) {
      return Response.json({
        data: {
          attributes: {
            token_prices: { [UNLISTED]: '2' },
            h24_price_change_percentage: { [UNLISTED]: '-4.5' },
          },
        },
      });
    }
    const currency = url.searchParams.get('vs_currencies')!;
    const price = currency === 'ngn' ? 1500 : 1;
    return Response.json(
      Object.fromEntries(
        url.searchParams
          .get('ids')!
          .split(',')
          .map((id) => [id, { [currency]: price }]),
      ),
    );
  });
  const usage = createUsage();
  const cache = memoryCache();
  const client = createCoinGeckoClient({
    plan: onchain ? 'demo' : 'keyless',
    apiKey: onchain ? 'test-key' : undefined,
    callsPerMinute: 100,
    usage,
    fetch,
  });
  const local = createLocalPrices({
    prices: createPriceService({ client, cache, usage }),
    fx: createFxRates({ cache, fetch }),
    coinList: createCoinList(client, cache),
    client,
    cache,
    onchain,
  });
  return { local, fetch };
}

describe('local prices', () => {
  it('prices coins and tokens in a currency CoinGecko has, without ≈', async () => {
    const { local } = setup();
    const prices = await local.get({ ids: ['solana'], mints: [BONK, SOL_MINT, UNLISTED] }, 'NGN');
    expect(prices.solana).toMatchObject({ price: 1500, approximate: false });
    expect(prices[BONK]).toMatchObject({ price: 1500, approximate: false });
    expect(prices[SOL_MINT]).toMatchObject({ price: 1500, approximate: false });
    // Two dollars at CoinGecko's own rate, not the separate one.
    expect(prices[UNLISTED]).toMatchObject({ price: 3000, change24h: -4.5, approximate: false });
  });

  it('converts from dollars and marks it for a currency CoinGecko lacks', async () => {
    const { local } = setup();
    const prices = await local.get({ ids: ['solana'], mints: [UNLISTED] }, 'GHS');
    expect(prices.solana).toMatchObject({ price: 12, approximate: true });
    expect(prices[UNLISTED]).toMatchObject({ price: 24, approximate: true });
  });

  it('fails clearly when no rate exists', async () => {
    const { local } = setup({ fxDown: true });
    await expect(local.get({ ids: ['solana'] }, 'GHS')).rejects.toBeInstanceOf(
      UnsupportedCurrencyError,
    );
  });

  it('leaves unlisted tokens out without a key', async () => {
    const { local, fetch } = setup({ onchain: false });
    expect(await local.get({ mints: [UNLISTED] }, 'NGN')).toEqual({});
    expect(fetch.mock.calls.some(([input]) => String(input).includes('onchain'))).toBe(false);
  });

  it('answers again from the cache with no new calls', async () => {
    const { local, fetch } = setup();
    await local.get({ mints: [BONK, UNLISTED] }, 'NGN');
    const calls = fetch.mock.calls.length;
    await local.get({ mints: [BONK, UNLISTED] }, 'NGN');
    expect(fetch.mock.calls.length).toBe(calls);
  });
});
