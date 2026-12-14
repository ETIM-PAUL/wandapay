import { describe, expect, it } from 'vitest';

import { formatChange, formatCompact, formatMoney, formatPrice } from './format';

describe('formatMoney', () => {
  it('drops decimals on big amounts', () => {
    expect(formatMoney(78_770.4, 'NGN')).toBe('₦78,770');
  });

  it('keeps cents on everyday amounts', () => {
    expect(formatMoney(57.5, 'USD')).toBe('$57.50');
  });

  it('keeps the meaningful digits of tiny prices', () => {
    expect(formatMoney(0.000012345678, 'USD')).toBe('$0.00001235');
  });

  it('puts the sign before the symbol', () => {
    expect(formatMoney(-4500, 'NGN')).toBe('-₦4,500');
  });
});

describe('formatCompact', () => {
  it('shortens big totals', () => {
    expect(formatCompact(1_234_000_000, 'NGN')).toBe('₦1.2B');
    expect(formatCompact(350_000, 'USD')).toBe('$350K');
    expect(formatCompact(999_990, 'USD')).toBe('$1M');
    expect(formatCompact(42, 'USD')).toBe('$42.00');
  });
});

describe('formatPrice', () => {
  it('marks converted prices', () => {
    expect(formatPrice({ price: 12, approximate: true }, 'USD')).toBe('≈$12.00');
    expect(formatPrice({ price: 12, approximate: false }, 'USD')).toBe('$12.00');
  });
});

describe('formatChange', () => {
  it('always shows a sign', () => {
    expect(formatChange(1.1179)).toBe('+1.1%');
    expect(formatChange(-3)).toBe('-3.0%');
  });
});
