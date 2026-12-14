import { parseTokenInput, SOL_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createCoinGeckoClient } from '../coingecko/client';
import { createUsage } from '../coingecko/usage';
import { createCoinList } from './coin-list';
import { createTokenResolver, KeyRequiredError } from './resolver';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const FAKE_BONK = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const NEW_TOKEN = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const THIN_COPY = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const listRow = (id: string, symbol: string, mint: string) => ({
  id,
  symbol,
  name: id,
  platforms: { solana: mint },
});

const onchainToken = (address: string, symbol: string, coinId: string | null) => ({
  address,
  name: symbol,
  symbol,
  decimals: 6,
  image_url: 'missing.png',
  coingecko_coin_id: coinId,
});

const pool = (mint: string, reserve: number, quote = SOL_MINT) => ({
  attributes: { reserve_in_usd: String(reserve) },
  relationships: {
    base_token: { data: { id: `solana_${mint}` } },
    quote_token: { data: { id: `solana_${quote}` } },
  },
});

function setup({ onchain = true } = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/coins/list')) {
      return Response.json([
        // The copy comes first, so only the ranking can put the real one ahead.
        listRow('bonk-copy', 'bonk', FAKE_BONK),
        listRow('bonk', 'bonk', BONK),
        { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', platforms: {} },
      ]);
    }
    if (pathname.endsWith('/search')) {
      return Response.json({ coins: [{ id: 'bonk' }, { id: 'bonk-copy' }] });
    }
    if (pathname.endsWith('/coins/bonk')) {
      return Response.json({
        name: 'Bonk',
        symbol: 'bonk',
        image: { large: 'https://img.example/bonk.jpg' },
        detail_platforms: { solana: { decimal_place: 5 } },
      });
    }
    if (pathname.endsWith('/search/pools')) {
      return Response.json({
        data: [
          pool(THIN_COPY, 10),
          // Billions against a made-up token count for nothing.
          pool(THIN_COPY, 1e9, 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN'),
          pool(NEW_TOKEN, 500),
          pool(NEW_TOKEN, 400),
        ],
        included: [NEW_TOKEN, THIN_COPY].map((mint) => ({
          id: `solana_${mint}`,
          type: 'token',
          attributes: onchainToken(mint, 'NEW', null),
        })),
      });
    }
    const mint = pathname.split('/').pop()!;
    if (mint === BONK) {
      return Response.json({ data: { attributes: onchainToken(BONK, 'Bonk', 'bonk') } });
    }
    if (mint === NEW_TOKEN) {
      return Response.json({ data: { attributes: onchainToken(NEW_TOKEN, 'NEW', null) } });
    }
    return new Response('{}', { status: 404 });
  });
  const client = createCoinGeckoClient({
    plan: onchain ? 'demo' : 'keyless',
    apiKey: onchain ? 'test-key' : undefined,
    callsPerMinute: 100,
    usage: createUsage(),
    fetch,
  });
  const cache = memoryCache();
  const coinList = createCoinList(client, cache);
  const resolver = createTokenResolver({ client, cache, coinList, onchain });
  const resolve = (text: string) => resolver.resolve(parseTokenInput(text)!);
  const calls = (part: string) =>
    fetch.mock.calls.filter(([input]) => String(input).includes(part)).length;
  return { resolve, calls, search: resolver.search };
}

describe('token resolver', () => {
  it('resolves an address, ticker, ID and QR code to one record', async () => {
    const { resolve } = setup();
    const inputs = [BONK, '$BONK', 'bonk', `solana:${SOL_MINT}?spl-token=${BONK}`];
    for (const input of inputs) {
      expect((await resolve(input))?.token).toEqual({
        mint: BONK,
        symbol: 'Bonk',
        name: 'Bonk',
        decimals: 6,
        logoUrl: null,
        coinId: 'bonk',
      });
    }
  });

  it('puts the biggest coin first and lists the others with the same ticker', async () => {
    const { resolve } = setup();
    const found = await resolve('$BONK');
    expect(found?.token.mint).toBe(BONK);
    expect(found?.alternatives).toEqual([
      { mint: FAKE_BONK, symbol: 'BONK', name: 'bonk-copy', coinId: 'bonk-copy' },
    ]);
  });

  it('searches listed coins in CoinGecko’s order, then unlisted tokens by liquidity', async () => {
    const { search } = setup();
    expect((await search('NE')).map(({ mint }) => mint)).toEqual([
      BONK,
      FAKE_BONK,
      NEW_TOKEN,
      THIN_COPY,
    ]);
  });

  it('searches listed coins only without a key', async () => {
    const { search, calls } = setup({ onchain: false });
    expect((await search('bonk')).map(({ mint }) => mint)).toEqual([BONK, FAKE_BONK]);
    expect(calls('/search/pools')).toBe(0);
  });

  it('answers SOL without asking CoinGecko', async () => {
    const { resolve, calls } = setup();
    for (const input of ['SOL', '$sol', 'solana', SOL_MINT]) {
      expect((await resolve(input))?.token).toMatchObject({ mint: SOL_MINT, decimals: 9 });
    }
    expect(calls('coingecko')).toBe(0);
  });

  it('finds an unlisted ticker by its pools, deepest liquidity first', async () => {
    const { resolve } = setup();
    const found = await resolve('NEW');
    expect(found?.token).toMatchObject({ mint: NEW_TOKEN, coinId: null });
    expect(found?.alternatives.map((match) => match.mint)).toEqual([THIN_COPY]);
  });

  it('returns null for an unknown address and remembers it', async () => {
    const { resolve, calls } = setup();
    const unknown = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';
    expect(await resolve(unknown)).toBeNull();
    expect(await resolve(unknown)).toBeNull();
    expect(calls(unknown)).toBe(1);
  });

  it('loads the coin list once', async () => {
    const { resolve, calls } = setup();
    await Promise.all([resolve(BONK), resolve('$bonk'), resolve('bonk')]);
    expect(calls('/coins/list')).toBe(1);
  });

  it('works for listed tokens without a key, using the coin record', async () => {
    const { resolve, calls } = setup({ onchain: false });
    expect((await resolve(BONK))?.token).toMatchObject({
      symbol: 'BONK',
      decimals: 5,
      logoUrl: 'https://img.example/bonk.jpg',
    });
    expect(calls('/onchain')).toBe(0);
  });

  it('says a key is needed for tokens that are not listed', async () => {
    const { resolve } = setup({ onchain: false });
    await expect(resolve(NEW_TOKEN)).rejects.toThrow(KeyRequiredError);
    await expect(resolve('$NEW')).rejects.toThrow(KeyRequiredError);
  });
});
