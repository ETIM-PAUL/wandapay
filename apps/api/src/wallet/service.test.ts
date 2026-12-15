import { SOL_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { buildApp } from '../app';
import { loadConfig } from '../config';

const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const NOW = Math.floor(Date.now() / 1000);

/** A wallet that holds 1 SOL and 500 BONK, having bought the BONK for 1 SOL. */
function world({ walletPlan = false, rpcDown = false, refusals = 0 } = {}) {
  const calls: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === 'rpc.example') {
      const { method, params } = JSON.parse(String(init?.body)) as {
        method: string;
        params: unknown[];
      };
      calls.push(method);
      // The node refuses a transaction newer than the caller accepts.
      const options = params[1] as { maxSupportedTransactionVersion?: number };
      if (method === 'getTransaction' && (options.maxSupportedTransactionVersion ?? 0) < 1) {
        return Response.json({ error: { code: -32015 } });
      }
      if (rpcDown && method !== 'getBalance' && method !== 'getTokenAccountsByOwner') {
        return new Response('', { status: 429 });
      }
      if (method === 'getTransaction' && refusals-- > 0) {
        return new Response('', { status: 429 });
      }
      const bonk = { amount: '500000000', decimals: 6 };
      const results: Record<string, unknown> = {
        getBalance: { value: 1e9 },
        getTokenAccountsByOwner: {
          value: JSON.stringify(params).includes('Tokenkeg')
            ? [{ account: { data: { parsed: { info: { mint: BONK, tokenAmount: bonk } } } } }]
            : [],
        },
        getSignaturesForAddress: [{ signature: 'buy', err: null }],
        getTransaction: {
          blockTime: NOW - 3600,
          meta: {
            err: null,
            fee: 5000,
            preBalances: [2e9 + 5000],
            postBalances: [1e9],
            postTokenBalances: [
              { accountIndex: 0, mint: BONK, owner: WALLET, uiTokenAmount: bonk },
            ],
          },
          transaction: { message: { accountKeys: [WALLET] } },
        },
      };
      return Response.json({ result: results[method] });
    }

    const path = url.pathname.replace('/api/v3', '');
    calls.push(path);
    if (path === '/coins/list') {
      return Response.json([
        { id: 'bonk', symbol: 'bonk', name: 'Bonk', platforms: { solana: BONK } },
      ]);
    }
    if (path === '/simple/supported_vs_currencies') return Response.json(['usd']);
    if (path === '/simple/price') {
      return Response.json({ solana: { usd: 100 }, bonk: { usd: 0.3 } });
    }
    if (path === '/coins/solana/market_chart') {
      return Response.json({ prices: [[(NOW - 3600) * 1000, 90]] });
    }
    if (walletPlan && path.endsWith('/pnl')) {
      return Response.json({
        data: {
          attributes: {
            total_realized_pnl_usd: '7',
            total_unrealized_pnl_usd: '8',
            token_stats: [],
          },
        },
      });
    }
    return new Response('{}', { status: 403 });
  });

  const config = loadConfig({
    APP_ENV: 'dev',
    MAINNET_RPC_URL: 'https://rpc.example',
    COINGECKO_API_KEY: 'test-key',
    COINGECKO_PLAN: 'pro',
  });
  return { app: buildApp(config, { fetch, wait: async () => {} }), calls };
}

const get = async (app: ReturnType<typeof world>['app'], path: string) => {
  const response = await app.inject(path);
  return { status: response.statusCode, body: response.json() };
};

describe('wallet routes', () => {
  it('works profit and loss out from the chain when the plan has no wallet data', async () => {
    const { app } = world();
    const { status, body } = await get(app, `/v1/wallets/${WALLET}`);
    expect(status).toBe(200);
    expect(body.totalValueUsd).toBe(250);
    expect(body.holdings).toMatchObject([
      { mint: BONK, symbol: 'BONK', amount: 500, valueUsd: 150 },
      { mint: SOL_MINT, symbol: 'SOL', amount: 1, valueUsd: 100 },
    ]);
    // 1 SOL worth $90 bought 500 BONK now worth $150.
    expect(body.pnl).toMatchObject({ source: 'chain', unrealizedUsd: 60, complete: true });
  });

  it('uses CoinGecko’s figures when the plan includes them', async () => {
    const { app, calls } = world({ walletPlan: true });
    const { body } = await get(app, `/v1/wallets/${WALLET}`);
    expect(body.pnl).toMatchObject({ source: 'coingecko', realizedUsd: 7, unrealizedUsd: 8 });
    expect(calls).not.toContain('getTransaction');
  });

  it('reads each transaction only once', async () => {
    const { app, calls } = world();
    await get(app, `/v1/wallets/${WALLET}/trades`);
    const { body } = await get(app, `/v1/wallets/${WALLET}/trades`);
    expect(body.trades).toMatchObject([
      { signature: 'buy', from: { symbol: 'SOL', amount: 1 }, to: { symbol: 'BONK' } },
    ]);
    expect(calls.filter((call) => call === 'getTransaction')).toHaveLength(1);
  });

  it('still shows holdings when the history cannot be read', async () => {
    const { app } = world({ rpcDown: true });
    const { status, body } = await get(app, `/v1/wallets/${WALLET}`);
    expect(status).toBe(200);
    expect(body.pnl).toBeNull();
    expect(body.holdings).toHaveLength(2);
  });

  it('waits out a rate limited node', async () => {
    const { app, calls } = world({ refusals: 2 });
    const { body } = await get(app, `/v1/wallets/${WALLET}`);
    expect(body.pnl).toMatchObject({ complete: true, unrealizedUsd: 60 });
    expect(calls.filter((call) => call === 'getTransaction')).toHaveLength(3);
  });

  it('skips the history when only balances are wanted', async () => {
    const { app, calls } = world();
    const { body } = await get(app, `/v1/wallets/${WALLET}?pnl=0`);
    expect(body).toMatchObject({ totalValueUsd: 250, pnl: null });
    expect(calls).not.toContain('getSignaturesForAddress');
  });

  it('rejects something that is not an address', async () => {
    const { app } = world();
    expect((await get(app, '/v1/wallets/hello')).status).toBe(400);
  });
});
