import { describe, expect, it, vi } from 'vitest';

import { memoryCache } from '../cache';
import { createWhatIfService, NoHistory } from './service';

const DAY = 86_400_000;
const prices = [
  [0, 2],
  [DAY, 3],
  [2 * DAY, 5],
];
const service = (get = vi.fn().mockResolvedValue({ prices })) => ({
  get,
  svc: createWhatIfService({
    client: { get } as never,
    coinList: {
      get: async () => ({ byMint: new Map(), byId: new Map(), bySymbol: new Map() }),
    } as never,
    cache: memoryCache(),
  }),
});
const SOL = 'So11111111111111111111111111111111111111112';

describe('what if service', () => {
  it('values $100 held from $2 to $5 at $250', async () => {
    const { svc } = service();
    const { result } = await svc.run({ mint: SOL, mode: 'hold', amountUsd: 100, days: 90 });
    expect(result.valueUsd).toBe(250);
  });
  it('asks CoinGecko once per coin and period', async () => {
    const { svc, get } = service();
    await svc.run({ mint: SOL, mode: 'hold', amountUsd: 1, days: 90 });
    await svc.run({ mint: SOL, mode: 'weekly', amountUsd: 1, days: 90 });
    expect(get).toHaveBeenCalledTimes(1);
  });
  it('refuses a token CoinGecko does not list', async () => {
    const { svc } = service();
    await expect(
      svc.run({
        mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        mode: 'hold',
        amountUsd: 1,
        days: 90,
      }),
    ).rejects.toBeInstanceOf(NoHistory);
  });
});
