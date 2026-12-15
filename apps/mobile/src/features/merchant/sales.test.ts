import type { Charge } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { today } from './sales';

const NOON = new Date(2026, 11, 15, 12).getTime();
const charge = (amount: number, paidAt?: number, currency = 'NGN'): Charge => ({
  id: String(amount),
  link: '',
  reference: '',
  label: null,
  fiat: { currency, amount },
  createdAt: 0,
  paidAt,
});

describe("today's sales", () => {
  it('adds up what was paid since midnight and ignores unpaid and older ones', () => {
    const yesterday = new Date(2026, 11, 14, 23).getTime();
    expect(
      today(
        [charge(4500, NOON - 3_600_000), charge(1500, NOON), charge(900), charge(700, yesterday)],
        NOON,
      ),
    ).toEqual({ total: 6000, count: 2, currency: 'NGN' });
  });

  it('is empty before the first sale', () => {
    expect(today([charge(100)], NOON)).toEqual({ total: 0, count: 0, currency: null });
  });
});
