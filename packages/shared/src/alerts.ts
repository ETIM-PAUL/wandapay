export const ALERT_KINDS = [
  'price_above',
  'price_below',
  'liquidity_below',
  'holders_above',
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Prices and liquidity are in US dollars; holders is the share held by the top ten wallets, in percent. */
export interface Alert {
  id: string;
  mint: string;
  symbol: string;
  kind: AlertKind;
  threshold: number;
  createdAt: number;
  /** Set once the alert has gone off. An alert fires once. */
  firedAt?: number;
}

export interface CreateAlertRequest {
  /** The phone's push token. It is also how the phone finds its own alerts. */
  deviceToken: string;
  mint: string;
  symbol: string;
  kind: AlertKind;
  threshold: number;
}

export interface AlertsResponse {
  alerts: Alert[];
  /** False when the server has no push credentials: alerts are kept but nothing can be sent. */
  pushConfigured: boolean;
}

/** Most alerts one phone may hold. */
export const MAX_ALERTS_PER_DEVICE = 20;

/** What a notification tap carries to the app. */
export interface AlertPush {
  alertId: string;
  mint: string;
  /** Falling price or liquidity suggests getting out; a rise suggests taking profit. */
  side: 'buy' | 'sell';
}

export function describeAlert(alert: Pick<Alert, 'kind' | 'threshold' | 'symbol'>): string {
  const symbol = alert.symbol.toUpperCase();
  const dollars = (value: number) =>
    `$${value.toLocaleString('en-US', { maximumSignificantDigits: 6 })}`;
  switch (alert.kind) {
    case 'price_above':
      return `${symbol} price rises above ${dollars(alert.threshold)}`;
    case 'price_below':
      return `${symbol} price falls below ${dollars(alert.threshold)}`;
    case 'liquidity_below':
      return `${symbol} liquidity falls below ${dollars(alert.threshold)}`;
    case 'holders_above':
      return `${symbol} top 10 wallets hold more than ${alert.threshold}%`;
  }
}

/** Starts the device ID of a phone that has no push service. The app watches its own alerts. */
export const LOCAL_TOKEN_PREFIX = 'local:';
