import type { CoinPrice } from '@wandapay/shared';
import WebSocket from 'ws';

const URL = 'wss://stream.coingecko.com/v1';
const CHANNEL = JSON.stringify({ channel: 'CGSimplePrice' });
/** CoinGecko allows 100 coin subscriptions per channel on one connection. */
const MAX_COINS = 100;

export interface PriceStreamOptions {
  apiKey: string;
  onPrice: (id: string, currency: string, data: Omit<CoinPrice, 'stale'>) => void;
  onError: (error: unknown) => void;
  url?: string;
  /** First reconnect delay; it doubles up to `maxDelayMs`. */
  minDelayMs?: number;
  maxDelayMs?: number;
}

/** Live prices from CoinGecko's CGSimplePrice channel. Needs a paid plan. */
export function createPriceStream(options: PriceStreamOptions) {
  const { minDelayMs = 1_000, maxDelayMs = 30_000 } = options;
  const coins = new Set<string>();
  const currencies = new Set<string>();
  let socket: WebSocket | undefined;
  let subscribed = false;
  let stopped = false;
  let delay = minDelayMs;
  let timer: NodeJS.Timeout | undefined;

  function send(payload: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }

  function setTokens() {
    if (!subscribed || coins.size === 0) return;
    send({
      command: 'message',
      identifier: CHANNEL,
      data: JSON.stringify({
        coin_id: [...coins],
        vs_currencies: [...currencies],
        action: 'set_tokens',
      }),
    });
  }

  function onMessage(raw: WebSocket.RawData) {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(String(raw)) as Record<string, unknown>;
    } catch (error) {
      options.onError(error);
      return;
    }
    if (message.type === 'confirm_subscription') {
      subscribed = true;
      delay = minDelayMs;
      setTokens();
      return;
    }
    const { c, i, vs, p, pp, t } = message;
    if (c !== 'C1' || typeof i !== 'string' || typeof vs !== 'string' || typeof p !== 'number') {
      return;
    }
    options.onPrice(i, vs.toUpperCase(), {
      price: p,
      change24h: typeof pp === 'number' ? pp : null,
      updatedAt: typeof t === 'number' ? t : null,
    });
  }

  function connect() {
    socket = new WebSocket(options.url ?? URL, {
      headers: { 'x-cg-pro-api-key': options.apiKey },
    });
    socket.on('open', () => send({ command: 'subscribe', identifier: CHANNEL }));
    socket.on('message', onMessage);
    socket.on('error', options.onError);
    socket.on('close', () => {
      subscribed = false;
      if (stopped) return;
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, maxDelayMs);
    });
  }

  return {
    /** Adds coins to the live feed, connecting on first use. */
    follow(ids: string[], currency: string) {
      let changed = false;
      for (const id of ids) {
        if (!coins.has(id) && coins.size < MAX_COINS) {
          coins.add(id);
          changed = true;
        }
      }
      const code = currency.toLowerCase();
      if (!currencies.has(code)) {
        currencies.add(code);
        changed = true;
      }
      if (!socket && !stopped) connect();
      else if (changed) setTokens();
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    },
  };
}
