import type { Charge } from '@wandapay/shared';

export interface Day {
  total: number;
  count: number;
  currency: string | null;
}

/** What was paid today, from the charges the server lists. Mixed currencies are not added up. */
export function today(charges: Charge[], now: number): Day {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const paid = charges.filter(
    (charge) => charge.paidAt !== undefined && charge.paidAt >= start.getTime(),
  );
  const currency = paid[0]?.fiat.currency ?? null;
  const same = paid.filter((charge) => charge.fiat.currency === currency);
  return {
    total: same.reduce((sum, charge) => sum + charge.fiat.amount, 0),
    count: same.length,
    currency,
  };
}
