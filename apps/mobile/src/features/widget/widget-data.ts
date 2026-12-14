import { SOL_MINT, STABLECOINS, type WalletResponse } from '@wandapay/shared';

import { summarize } from '../portfolio/summary';
import { formatChange, formatMoney } from '../prices/format';

/** What the widget keeps between refreshes, so it has something to show when a refresh fails. */
export interface Snapshot {
  address: string;
  currency: string;
  approximate: boolean;
  /** Already in the user's currency. */
  spendable: number;
  total: number;
  mover: { label: string; change24h: number } | null;
  /** UNIX time in milliseconds of the data. */
  updatedAt: number;
}

export interface WidgetView {
  spendable: string;
  total: string;
  mover: { text: string; up: boolean } | null;
  updated: string;
}

/** SOL and dollar coins: what can be paid with without first selling a token. */
export function toSnapshot(data: WalletResponse, now: number): Snapshot {
  const { address, currency, approximate, rate, holdings, totalValueUsd } = data;
  const cash = holdings
    .filter(({ mint }) => mint === SOL_MINT || STABLECOINS.has(mint))
    .reduce((sum, holding) => sum + (holding.valueUsd ?? 0), 0);
  const top = summarize(data).movers[0];
  return {
    address,
    currency,
    approximate,
    spendable: cash * rate,
    total: totalValueUsd * rate,
    mover: top ? { label: top.label, change24h: top.change24h! } : null,
    updatedAt: now,
  };
}

/** "14:05", or "13 Dec 14:05" once the data is from another day. */
function describeTime(time: number, now: number): string {
  const date = new Date(time);
  const two = (n: number) => String(n).padStart(2, '0');
  const clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (date.toDateString() === new Date(now).toDateString()) return clock;
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[date.getMonth()];
  return `${date.getDate()} ${month} ${clock}`;
}

export function toView(snapshot: Snapshot, hidden: boolean, now: number): WidgetView {
  const { currency, approximate, mover } = snapshot;
  const money = (amount: number) =>
    hidden ? '••••••' : `${approximate ? '≈' : ''}${formatMoney(amount, currency)}`;
  return {
    spendable: money(snapshot.spendable),
    total: money(snapshot.total),
    // A percentage gives no amount away, so it stays when amounts are hidden.
    mover: mover
      ? { text: `${mover.label} ${formatChange(mover.change24h)}`, up: mover.change24h >= 0 }
      : null,
    updated: describeTime(snapshot.updatedAt, now),
  };
}
