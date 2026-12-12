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
      const app = buildApp(loadConfig({}));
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
});
