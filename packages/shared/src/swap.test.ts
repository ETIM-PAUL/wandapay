import { describe, expect, it } from 'vitest';

import { fromBaseUnits, toBaseUnits } from './swap';

describe('swap amounts', () => {
  it('reads what people type', () => {
    expect(toBaseUnits('1.5', 6)).toBe(1_500_000n);
    expect(toBaseUnits('0.000001', 6)).toBe(1n);
    expect(toBaseUnits('20', 9)).toBe(20_000_000_000n);
  });

  it('refuses anything that is not a plain positive amount', () => {
    for (const bad of ['', '0', '0.0', '-1', '1e3', '1,5', 'abc', '1.', '.5', '1.0000001']) {
      expect(toBaseUnits(bad, 6)).toBeNull();
    }
  });

  it('writes amounts back without trailing zeros', () => {
    expect(fromBaseUnits(1_500_000n, 6)).toBe('1.5');
    expect(fromBaseUnits(1n, 6)).toBe('0.000001');
    expect(fromBaseUnits(2_000_000n, 6)).toBe('2');
    expect(fromBaseUnits(-250_000n, 6)).toBe('-0.25');
    expect(fromBaseUnits(5n, 0)).toBe('5');
  });
});
