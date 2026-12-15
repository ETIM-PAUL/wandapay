import { describe, expect, it } from 'vitest';

import { coinsFor, formatCoins } from './convert';

describe('price lens', () => {
  it('turns a price into coins', () => {
    expect(coinsFor(25_000, 120_000)).toBeCloseTo(0.2083, 3);
    expect(coinsFor(25_000, undefined)).toBeNull();
    expect(coinsFor(0, 100)).toBeNull();
  });

  it('writes coins with a sensible number of digits', () => {
    expect(formatCoins(0.20833)).toBe('0.21');
    expect(formatCoins(16.3456)).toBe('16.35');
    expect(formatCoins(12_345.6)).toBe('12,346');
  });
});
