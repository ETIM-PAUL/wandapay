import { describe, expect, it, vi } from 'vitest';

import { createCoinGeckoClient } from './client';
import { createUsage } from './usage';

describe('daily call budget', () => {
  it('stops sending after the day is used up, and starts again tomorrow', async () => {
    let time = Date.UTC(2026, 11, 15, 10);
    const fetch = vi.fn(async () => new Response('{}'));
    const client = createCoinGeckoClient({
      plan: 'demo',
      apiKey: 'k',
      callsPerMinute: 1000,
      callsPerDay: 3,
      usage: createUsage(),
      fetch: fetch as never,
      now: () => time,
    });
    for (let i = 0; i < 3; i++) await client.get('/simple/price', {});
    await expect(client.get('/simple/price', {})).rejects.toMatchObject({ kind: 'throttled' });
    expect(fetch).toHaveBeenCalledTimes(3);
    time += 86_400_000;
    await expect(client.get('/simple/price', {})).resolves.toEqual({});
  });
});
