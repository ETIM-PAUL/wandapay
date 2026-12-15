import { describe, expect, it } from 'vitest';

import { dayKey, toSalesView } from './sales-view';

const NOON = new Date(2026, 11, 15, 12).getTime();
const snapshot = { currency: 'NGN', total: 6000, count: 2, day: dayKey(NOON), updatedAt: NOON };

describe('sales widget view', () => {
  it('shows today and hides amounts when asked', () => {
    expect(toSalesView(snapshot, false, NOON, 'NGN')).toEqual({
      total: '₦6,000',
      count: '2 sales',
    });
    expect(toSalesView(snapshot, true, NOON, 'NGN')).toEqual({ total: '••••••', count: '' });
  });

  it('starts a new day from zero', () => {
    const tomorrow = NOON + 24 * 3_600_000;
    expect(toSalesView(snapshot, false, tomorrow, 'NGN')).toEqual({
      total: '₦0.00',
      count: '0 sales',
    });
  });
});
