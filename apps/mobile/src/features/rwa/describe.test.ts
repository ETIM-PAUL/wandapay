import { describe, expect, it } from 'vitest';

import { describePremium } from './describe';

describe('describePremium', () => {
  it('says which side of the average a price is on', () => {
    expect(describePremium(2.14)).toBe('2.1% above average');
    expect(describePremium(-0.4)).toBe('0.4% below average');
    expect(describePremium(0.01)).toBe('In line with average');
  });
});
