import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createCoinGeckoClient } from '../coingecko/client';
import { createUsage } from '../coingecko/usage';
import { createRwaService, premium } from './service';

const row = (id: string, price: number) => ({
  id,
  symbol: id,
  name: id,
  asset_type: 'stock',
  tokenized_market_data: { current_price: price, price_change_percentage_24h: 1 },
});

function setup({ onchain = true, refuse = '' } = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/rwas/markets')) {
      return Response.json([row('nvidia', 100), row('gold', 4000), row('nowhere', 5)]);
    }
    if (refuse && pathname.endsWith(`/rwas/${refuse}`)) {
      return new Response('{}', { status: 429 });
    }
    const token = (symbol: string, mint?: string) => ({
      symbol,
      name: symbol,
      platforms: mint ? { solana: mint } : { ethereum: '0x1' },
      issuer_details: { name: 'xStocks' },
    });
    if (pathname.endsWith('/rwas/nvidia')) {
      return Response.json({
        tokens: [token('thin', 'thin'), token('nvdax', 'nvdax'), token('unused', 'unused')],
      });
    }
    if (pathname.endsWith('/rwas/gold')) return Response.json({ tokens: [token('gram', 'gram')] });
    if (pathname.endsWith('/rwas/nowhere')) return Response.json({ tokens: [token('eth')] });
    const quote = (address: string, price: string, reserve: string) => ({
      attributes: { address, price_usd: price, total_reserve_in_usd: reserve },
    });
    return Response.json({
      data: [
        quote('nvdax', '102', '500000'),
        quote('thin', '99', '20'),
        quote('gram', '128', '900'),
      ],
    });
  });
  const client = createCoinGeckoClient({
    plan: 'demo',
    apiKey: 'test-key',
    callsPerMinute: 100,
    usage: createUsage(),
    fetch,
  });
  return { rwa: createRwaService({ client, cache: memoryCache(), onchain }), fetch };
}

describe('real-world assets', () => {
  it('lists assets with Solana tokens, the deepest market first', async () => {
    const { rwa } = setup();
    const { assets, complete } = await rwa.list();
    expect(complete).toBe(true);
    expect(assets.map((asset) => asset.id)).toEqual(['nvidia', 'gold']);
    expect(assets[0]!.tokens).toMatchObject([
      { mint: 'nvdax', liquidityUsd: 500_000, premiumPercent: expect.closeTo(2) },
      { mint: 'thin', liquidityUsd: 20, premiumPercent: expect.closeTo(-1) },
    ]);
  });

  it('does not compare a token that tracks a different amount', async () => {
    const { rwa } = setup();
    const gold = (await rwa.list()).assets[1]!;
    expect(gold.tokens[0]).toMatchObject({ priceUsd: 128, premiumPercent: null });
  });

  it('lists tokens without prices when there is no key', async () => {
    const { rwa } = setup({ onchain: false });
    const [nvidia] = (await rwa.list()).assets;
    expect(nvidia!.tokens[0]).toMatchObject({ priceUsd: null, liquidityUsd: null });
  });

  it('carries on next time after being throttled', async () => {
    const { rwa, fetch } = setup({ refuse: 'gold' });
    const first = await rwa.list();
    expect(first.complete).toBe(false);
    expect(first.assets.map((asset) => asset.id)).toEqual(['nvidia']);
    const asked = fetch.mock.calls.filter(([url]) => String(url).includes('/rwas/nowhere'));
    expect(asked).toHaveLength(0);
  });

  it('works out the premium against the average', () => {
    expect(premium(110, 100)).toBeCloseTo(10);
    expect(premium(3, 100)).toBeNull();
    expect(premium(null, 100)).toBeNull();
  });
});
