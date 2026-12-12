import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createCoinGeckoClient } from './client';
import { createPriceService, TTL_SECONDS, UnsupportedCurrencyError } from './prices';
import { createUsage } from './usage';

function setup(callsPerMinute = 100) {
  let time = 1_000_000;
  const now = () => time;
  const state = { status: 200, price: 78_793 };
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('supported_vs_currencies')) {
      return Response.json(['usd', 'ngn']);
    }
    if (state.status !== 200) return new Response('{}', { status: state.status });
    const ids = url.searchParams.get('ids')!.split(',');
    return Response.json(
      Object.fromEntries(
        ids
          .filter((id) => id !== 'nope')
          .map((id) => [id, { ngn: state.price, ngn_24h_change: 1.2, last_updated_at: 5 }]),
      ),
    );
  });
  const usage = createUsage();
  const client = createCoinGeckoClient({
    plan: 'demo',
    apiKey: 'test-key',
    callsPerMinute,
    usage,
    fetch,
    now,
  });
  const service = createPriceService({ client, cache: memoryCache(now), usage, now });
  const priceCalls = () =>
    fetch.mock.calls.filter(([input]) => String(input).includes('/simple/price')).length;
  return {
    service,
    usage,
    fetch,
    state,
    priceCalls,
    pass: (seconds: number) => void (time += seconds * 1000),
  };
}

describe('price service', () => {
  it('sends the key in a header, never in the URL', async () => {
    const { service, fetch } = setup();
    await service.get(['solana'], 'NGN');
    for (const [url, init] of fetch.mock.calls) {
      expect(String(url)).not.toContain('test-key');
      expect((init?.headers as Record<string, string>)['x-cg-demo-api-key']).toBe('test-key');
    }
  });

  it('answers from the cache until the price is due', async () => {
    const { service, priceCalls, pass } = setup();
    const first = await service.get(['solana'], 'NGN');
    expect(first.solana).toEqual({ price: 78_793, change24h: 1.2, updatedAt: 5, stale: false });

    pass(TTL_SECONDS.price - 1);
    await service.get(['solana'], 'NGN');
    expect(priceCalls()).toBe(1);

    pass(2);
    await service.get(['solana'], 'NGN');
    expect(priceCalls()).toBe(2);
  });

  it('makes one call for a burst of requests', async () => {
    const { service, priceCalls } = setup();
    await Promise.all(Array.from({ length: 20 }, () => service.get(['solana'], 'NGN')));
    expect(priceCalls()).toBe(1);
  });

  it('serves the old price, marked stale, when CoinGecko fails', async () => {
    const { service, state, pass } = setup();
    await service.get(['solana'], 'NGN');
    state.status = 500;
    pass(TTL_SECONDS.price + 1);
    const prices = await service.get(['solana'], 'NGN');
    expect(prices.solana).toMatchObject({ price: 78_793, stale: true });
  });

  it('fails when CoinGecko fails and there is nothing cached', async () => {
    const { service, state } = setup();
    state.status = 500;
    await expect(service.get(['solana'], 'NGN')).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('leaves out unknown coins and does not ask about them again', async () => {
    const { service, priceCalls } = setup();
    expect(await service.get(['nope'], 'NGN')).toEqual({});
    await service.get(['nope'], 'NGN');
    expect(priceCalls()).toBe(1);
  });

  it('refuses a currency CoinGecko does not have, without a price call', async () => {
    const { service, priceCalls } = setup();
    await expect(service.get(['solana'], 'GHS')).rejects.toBeInstanceOf(UnsupportedCurrencyError);
    expect(priceCalls()).toBe(0);
  });

  it('holds calls back at its own limit and lets them through a minute later', async () => {
    // Two calls: the currency list, then the first price.
    const { service, usage, pass } = setup(2);
    await service.get(['solana'], 'NGN');
    await expect(service.get(['bonk'], 'NGN')).rejects.toMatchObject({ kind: 'throttled' });
    expect(usage.snapshot()).toMatchObject({ upstreamCalls: 2, throttled: 1 });

    pass(61);
    await expect(service.get(['bonk'], 'NGN')).resolves.toHaveProperty('bonk');
  });

  it('stops calling after CoinGecko says 429', async () => {
    const { service, state, priceCalls } = setup();
    state.status = 429;
    await expect(service.get(['solana'], 'NGN')).rejects.toMatchObject({ kind: 'throttled' });
    await expect(service.get(['solana'], 'NGN')).rejects.toMatchObject({ kind: 'throttled' });
    expect(priceCalls()).toBe(1);
  });

  it('serves a price pushed by the WebSocket without a call', async () => {
    const { service, priceCalls } = setup();
    await service.record('solana', 'ngn', { price: 80_000, change24h: null, updatedAt: 9 });
    const prices = await service.get(['solana'], 'NGN');
    expect(prices.solana).toMatchObject({ price: 80_000, stale: false });
    expect(priceCalls()).toBe(0);
  });
});
