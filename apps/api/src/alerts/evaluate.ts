import type { Alert } from '@wandapay/shared';

/** What is known about a token right now. Null means the figure could not be read. */
export interface Snapshot {
  priceUsd: number | null;
  liquidityUsd: number | null;
  top10Percent: number | null;
}

/** Has the alert's condition come true? Unknown figures never fire an alert. */
export function triggered(alert: Pick<Alert, 'kind' | 'threshold'>, now: Snapshot): boolean {
  switch (alert.kind) {
    case 'price_above':
      return now.priceUsd !== null && now.priceUsd >= alert.threshold;
    case 'price_below':
      return now.priceUsd !== null && now.priceUsd <= alert.threshold;
    case 'liquidity_below':
      return now.liquidityUsd !== null && now.liquidityUsd <= alert.threshold;
    case 'holders_above':
      return now.top10Percent !== null && now.top10Percent >= alert.threshold;
  }
}

/** The figure to quote in the notification. */
export function reading(alert: Pick<Alert, 'kind'>, now: Snapshot): string {
  const dollars = (value: number | null) =>
    value === null
      ? 'unknown'
      : `$${value.toLocaleString('en-US', { maximumSignificantDigits: 4 })}`;
  switch (alert.kind) {
    case 'price_above':
    case 'price_below':
      return dollars(now.priceUsd);
    case 'liquidity_below':
      return dollars(now.liquidityUsd);
    case 'holders_above':
      return now.top10Percent === null ? 'unknown' : `${now.top10Percent.toFixed(1)}%`;
  }
}
