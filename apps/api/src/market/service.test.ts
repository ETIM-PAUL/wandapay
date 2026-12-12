import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createCoinGeckoClient } from '../coingecko/client';
import { createUsage } from '../coingecko/usage';
import { KeyRequiredError } from '../tokens/resolver';
import { createMarketService, MARKET_TTL_SECONDS } from './service';

const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const OTHER = 'So11111111111111111111111111111111111111112';
const NOW = Date.parse('2026-12-13T00:00:00Z');

const JUNK = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

const pool = (address: string, base: string, reserve: string, createdAt: string, quote = MINT) => ({
  attributes: {
    address,
    name: address,
    pool_created_at: createdAt,
    reserve_in_usd: reserve,
    volume_usd: { h24: '100' },
    transactions: { h24: { buys: 10, sells: 4, buyers: 8, sellers: 3 } },
  },
  relationships: {
    base_token: { data: { id: `solana_${base}` } },
    quote_token: { data: { id: `solana_${quote}` } },
    dex: { data: { id: 'raydium' } },
  },
});

const trade = (from: string, to: string, usd: string, at: string) => ({
  attributes: {
    from_token_address: from,
    to_token_address: to,
    volume_in_usd: usd,
    block_timestamp: at,
  },
});

function setup({ onchain = true } = {}) {
  let time = NOW;
  const state = { pools: 200, trades: 200 };
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/pools')) {
      if (state.pools !== 200) return new Response('{}', { status: state.pools });
      return Response.json({
        data: [
          pool('Shallow', MINT, '1000', '2026-11-01T00:00:00Z', OTHER),
          // Here our token is the quote, so this pool's "sells" are our buys.
          pool('Deep', OTHER, '9000', '2026-12-03T00:00:00Z'),
          pool('Fake', JUNK, '1800000000', '2020-01-01T00:00:00Z'),
        ],
      });
    }
    if (pathname.endsWith('/trades')) {
      if (state.trades !== 200) return new Response('{}', { status: state.trades });
      return Response.json({
        data: [
          trade(OTHER, MINT, '25', '2026-12-12T23:00:00Z'),
          trade(MINT, OTHER, '75', '2026-12-12T22:00:00Z'),
        ],
      });
    }
    return Response.json({
      data: {
        attributes: {
          ohlcv_list: [
            [200, 2, 3, 1, 2.5, 50],
            [100, 1, 2, 1, 2, 40],
          ],
        },
      },
    });
  });
  const client = createCoinGeckoClient({
    plan: 'demo',
    apiKey: 'test-key',
    callsPerMinute: 100,
    usage: createUsage(),
    fetch,
    now: () => time,
  });
  const market = createMarketService({
    client,
    cache: memoryCache(() => time),
    onchain,
    now: () => time,
  });
  return {
    market,
    fetch,
    state,
    pass: (seconds: number) => void (time += seconds * 1000),
  };
}

describe('market service', () => {
  it('adds up the pools and reads sell pressure from the deepest one', async () => {
    const { market, fetch } = setup();
    const summary = await market.summary(MINT);
    expect(summary).toMatchObject({
      liquidityUsd: 10_000,
      volume24hUsd: 200,
      poolsCounted: 2,
      oldestPoolAt: '2026-11-01T00:00:00Z',
      ageDays: 42,
      activity24h: { buys: 14, sells: 14, buyers: 11, sellers: 11 },
      recent: { trades: 2, buyVolumeUsd: 25, sellVolumeUsd: 75, sellShare: 0.75 },
    });
    expect(summary?.topPools[0]).toMatchObject({ address: 'Deep', dex: 'raydium' });
    expect(String(fetch.mock.calls[1]![0])).toContain('/pools/Deep/trades');
  });

  it('ignores pools against made-up tokens', async () => {
    const { market } = setup();
    const summary = await market.summary(MINT);
    expect(summary?.topPools.map((entry) => entry.address)).toEqual(['Deep', 'Shallow']);
  });

  it('still answers when only the trades fail', async () => {
    const { market, state } = setup();
    state.trades = 500;
    expect(await market.summary(MINT)).toMatchObject({ liquidityUsd: 10_000, recent: null });
  });

  it('has nothing to say about a token without pools', async () => {
    const { market, state } = setup();
    state.pools = 404;
    expect(await market.summary(MINT)).toBeNull();
    expect(await market.chart(MINT, '1D')).toBeNull();
  });

  it('caches, then serves the old figures when CoinGecko fails', async () => {
    const { market, fetch, state, pass } = setup();
    await market.summary(MINT);
    await market.summary(MINT);
    expect(fetch).toHaveBeenCalledTimes(2);

    state.pools = 500;
    state.trades = 500;
    pass(MARKET_TTL_SECONDS.pools + 1);
    expect(await market.summary(MINT)).toMatchObject({ liquidityUsd: 10_000 });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('returns candles oldest first', async () => {
    const { market, fetch } = setup();
    const candles = await market.chart(MINT, '1W');
    expect(candles?.map((candle) => candle.time)).toEqual([100, 200]);
    expect(String(fetch.mock.calls.at(-1)![0])).toContain('/pools/Deep/ohlcv/hour?aggregate=1');
  });

  it('needs a key', async () => {
    const { market } = setup({ onchain: false });
    await expect(market.summary(MINT)).rejects.toThrow(KeyRequiredError);
  });
});
