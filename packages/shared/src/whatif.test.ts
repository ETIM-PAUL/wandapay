import { describe, expect, it } from 'vitest';

import { type PricePoint, whatIfHold, whatIfWeekly } from './whatif';

const DAY = 86_400_000;
/** Prices 1, 2, 4, 2, 4 ... one a day. */
const points = (prices: number[]): PricePoint[] => prices.map((p, i) => [i * DAY, p]);

describe('whatIfHold', () => {
  it('matches a manual calculation', () => {
    // $100 at $2 buys 50 tokens; at $5 they are worth $250.
    const r = whatIfHold(points([2, 3, 5]), 100)!;
    expect(r.valueUsd).toBe(250);
    expect(r.gainUsd).toBe(150);
    expect(r.gainPercent).toBe(150);
  });
  it('returns null with no history or no amount', () => {
    expect(whatIfHold([], 100)).toBeNull();
    expect(whatIfHold(points([2, 3]), 0)).toBeNull();
  });
});

describe('whatIfWeekly', () => {
  it('buys on day 0, 7 and 14', () => {
    const prices = Array.from({ length: 15 }, (_, i) =>
      i === 0 ? 1 : i === 7 ? 2 : i === 14 ? 4 : 3,
    );
    const r = whatIfWeekly(points(prices), 10)!;
    // 10/1 + 10/2 + 10/4 = 17.5 tokens, worth 17.5 * 4 = 70 for 30 invested.
    expect(r.buys).toBe(3);
    expect(r.investedUsd).toBe(30);
    expect(r.valueUsd).toBe(70);
  });
  it('skips weeks with no price after a gap', () => {
    const r = whatIfWeekly(
      [
        [0, 1],
        [20 * DAY, 2],
      ],
      10,
    )!;
    expect(r.buys).toBe(2);
  });
});
