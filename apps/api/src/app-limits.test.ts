import { describe, expect, it } from 'vitest';

import { buildApp } from './app';
import { loadConfig } from './config';

describe('API limits', () => {
  it('limits a costly route to 20 requests a minute', async () => {
    const app = buildApp(loadConfig({ APP_ENV: 'dev' }), { requestsPerMinute: 1000 });
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) {
      const res = await app.inject({ method: 'POST', url: '/v1/swap/quote', payload: {} });
      codes.push(res.statusCode);
    }
    expect(codes.slice(0, 20)).toEqual(Array(20).fill(400));
    expect(codes[21]).toBe(429);
  });
  it('rejects a huge body', async () => {
    const app = buildApp(loadConfig({ APP_ENV: 'dev' }));
    const res = await app.inject({
      method: 'POST',
      url: '/v1/pay/submit',
      payload: { signedTransaction: 'x'.repeat(100_000) },
    });
    expect(res.statusCode).toBe(413);
  });
});
