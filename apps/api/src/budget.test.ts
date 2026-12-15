import { describe, expect, it } from 'vitest';

import { dailyActiveCapacity } from './budget';
import { createUsage, endpointOf } from './coingecko/usage';

describe('budget', () => {
  it('keeps 2x headroom', () => {
    // 300,000 a month is 10,000 a day; half of that is 5,000; at 50 a user that is 100 people.
    expect(dailyActiveCapacity({ monthlyCalls: 300_000, callsPerActiveUserDay: 50 })).toBe(100);
  });
  it('is unbounded when a user costs nothing', () => {
    expect(dailyActiveCapacity({ monthlyCalls: 10_000, callsPerActiveUserDay: 0 })).toBe(Infinity);
  });
});

describe('usage', () => {
  it('folds ids out of endpoints', () => {
    expect(
      endpointOf(
        '/onchain/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN/info',
      ),
    ).toBe('/onchain/networks/solana/tokens/:id/info');
    expect(endpointOf('/simple/price')).toBe('/simple/price');
  });
  it('measures calls per active user and starts again each day', () => {
    let time = Date.UTC(2026, 11, 15, 10);
    const usage = createUsage(() => time);
    usage.seen('1.1.1.1');
    usage.seen('1.1.1.1');
    usage.seen('2.2.2.2');
    for (let i = 0; i < 10; i++) usage.add('upstreamCalls');
    expect(usage.snapshot()).toMatchObject({ activeUsersToday: 2, callsPerActiveUserToday: 5 });
    time += 86_400_000;
    expect(usage.snapshot()).toMatchObject({ activeUsersToday: 0, callsPerActiveUserToday: null });
  });
});
