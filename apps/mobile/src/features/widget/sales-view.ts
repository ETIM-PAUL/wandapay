import { formatMoney } from '../prices/format';

/** What the sales widget keeps between refreshes. */
export interface SalesSnapshot {
  currency: string | null;
  total: number;
  count: number;
  /** The local calendar day the figures are for, so a new day starts from zero. */
  day: string;
  updatedAt: number;
}

export interface SalesView {
  total: string;
  count: string;
}

export const dayKey = (time: number) => new Date(time).toDateString();

export function toSalesView(
  snapshot: SalesSnapshot,
  hidden: boolean,
  now: number,
  fallbackCurrency: string,
): SalesView {
  // Yesterday's figures are not today's.
  const current = snapshot.day === dayKey(now);
  const total = current ? snapshot.total : 0;
  const count = current ? snapshot.count : 0;
  const currency = snapshot.currency ?? fallbackCurrency;
  return {
    total: hidden ? '••••••' : formatMoney(total, currency),
    count: hidden ? '' : count === 1 ? '1 sale' : `${count} sales`,
  };
}
