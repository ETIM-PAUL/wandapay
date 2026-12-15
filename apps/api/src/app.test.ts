import { CURRENCY_HEADER } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { buildApp } from './app';
import { loadConfig } from './config';

describe('API', () => {
  it('reports its environment on /health without leaking the RPC URL', async () => {
    const config = loadConfig({
      APP_ENV: 'staging',
      SOLANA_RPC_URL: 'https://rpc.example/?api-key=secret',
      RENDER_GIT_COMMIT: 'abc123',
    });
    const response = await buildApp(config).inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      env: 'staging',
      cluster: 'devnet',
      version: 'abc123',
    });
    expect(response.body).not.toContain('secret');
  });

  describe('currency header', () => {
    function appWithEcho() {
      const app = buildApp(loadConfig({ APP_ENV: 'dev' }));
      app.get('/echo', (request) => ({ currency: request.currency }));
      return app;
    }

    it('reads the currency the app sends', async () => {
      const response = await appWithEcho().inject({
        url: '/echo',
        headers: { [CURRENCY_HEADER]: 'ngn' },
      });
      expect(response.json()).toEqual({ currency: 'NGN' });
    });

    it('falls back to US dollars when the header is missing', async () => {
      const response = await appWithEcho().inject({ url: '/echo' });
      expect(response.json()).toEqual({ currency: 'USD' });
    });

    it('rejects a malformed currency', async () => {
      const response = await appWithEcho().inject({
        url: '/echo',
        headers: { [CURRENCY_HEADER]: 'naira' },
      });
      expect(response.statusCode).toBe(400);
    });
  });

  it('refuses to start prod without a private RPC URL', () => {
    expect(() => loadConfig({ APP_ENV: 'prod' })).toThrow(/SOLANA_RPC_URL/);
  });

  describe('prices', () => {
    const coingecko: typeof fetch = async (input) =>
      String(input).includes('supported_vs_currencies')
        ? Response.json(['usd', 'ngn'])
        : Response.json({ solana: { ngn: 78793, ngn_24h_change: 1.2, last_updated_at: 5 } });
    const app = (requestsPerMinute?: number) =>
      buildApp(loadConfig({ APP_ENV: 'dev', COINGECKO_API_KEY: 'top-secret' }), {
        fetch: coingecko,
        requestsPerMinute,
      });

    it('returns SOL in the requested currency, with attribution and no key', async () => {
      const response = await app().inject({
        url: '/v1/prices?ids=solana',
        headers: { [CURRENCY_HEADER]: 'NGN' },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        currency: 'NGN',
        prices: {
          solana: { price: 78793, change24h: 1.2, updatedAt: 5, stale: false, approximate: false },
        },
        attribution: 'Data by CoinGecko API',
      });
      expect(response.body).not.toContain('top-secret');
    });

    it('rejects missing or malformed coin IDs', async () => {
      for (const url of ['/v1/prices', '/v1/prices?ids=', '/v1/prices?ids=So%2F..']) {
        expect((await app().inject({ url })).statusCode).toBe(400);
      }
    });

    it('says when a currency has no prices', async () => {
      const response = await app().inject({
        url: '/v1/prices?ids=solana',
        headers: { [CURRENCY_HEADER]: 'GHS' },
      });
      expect(response.statusCode).toBe(422);
    });

    it('limits how often one caller may ask', async () => {
      const limited = app(2);
      const codes: number[] = [];
      for (let i = 0; i < 3; i++) {
        codes.push((await limited.inject({ url: '/v1/prices?ids=solana' })).statusCode);
      }
      expect(codes[2]).toBe(429);
      expect((await limited.inject({ url: '/health' })).statusCode).toBe(200);
    });
  });

  it('refuses to start prod without a CoinGecko key', () => {
    expect(() => loadConfig({ APP_ENV: 'prod', SOLANA_RPC_URL: 'https://rpc.example' })).toThrow(
      /COINGECKO_API_KEY/,
    );
  });
});
