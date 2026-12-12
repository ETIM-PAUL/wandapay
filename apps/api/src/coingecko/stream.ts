import WebSocket from 'ws';

import type { RawPrice } from './prices';

const URL = 'wss://stream.coingecko.com/v1';
/** Listed coins, by CoinGecko ID. */
const COINS = JSON.stringify({ channel: 'CGSimplePrice' });
/** Any token, by network and address, in US dollars. */
const TOKENS = JSON.stringify({ channel: 'OnchainSimpleTokenPrice' });
/** CoinGecko allows 100 subscriptions per channel on one connection. */
const MAX_PER_CHANNEL = 100;

export interface PriceStreamOptions {
  apiKey: string;
  onCoinPrice: (id: string, currency: string, data: RawPrice) => void;
  onTokenPrice: (mint: string, data: RawPrice) => void;
  onError: (error: unknown) => void;
  url?: string;
  /** First reconnect delay; it doubles up to `maxDelayMs`. */
  minDelayMs?: number;
  maxDelayMs?: number;
}

/** Live prices from CoinGecko's WebSocket channels. Needs a paid plan. */
export function createPriceStream(options: PriceStreamOptions) {
  const { minDelayMs = 1_000, maxDelayMs = 30_000 } = options;
  const coins = new Set<string>();
  const currencies = new Set<string>();
  const tokens = new Set<string>();
  /** Channels CoinGecko has confirmed on the current connection. */
  const subscribed = new Set<string>();
  let socket: WebSocket | undefined;
  let stopped = false;
  let delay = minDelayMs;
  let timer: NodeJS.Timeout | undefined;

  function send(payload: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }

  function setTokens(channel: string) {
    if (!subscribed.has(channel)) return;
    const data =
      channel === COINS
        ? { coin_id: [...coins], vs_currencies: [...currencies] }
        : { 'network_id:token_addresses': [...tokens].map((mint) => `solana:${mint}`) };
    send({
      command: 'message',
      identifier: channel,
      data: JSON.stringify({ ...data, action: 'set_tokens' }),
    });
  }

  /** The channels something is being followed on. */
  const wanted = () => [...(coins.size ? [COINS] : []), ...(tokens.size ? [TOKENS] : [])];

  function onMessage(raw: WebSocket.RawData) {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(String(raw)) as Record<string, unknown>;
    } catch (error) {
      options.onError(error);
      return;
    }
    if (message.type === 'confirm_subscription') {
      const channel = String(message.identifier);
      subscribed.add(channel);
      delay = minDelayMs;
      setTokens(channel);
      return;
    }
    const { c, i, vs, ta, p, pp, t } = message;
    if (typeof p !== 'number') return;
    const data = {
      price: p,
      change24h: typeof pp === 'number' ? pp : null,
      updatedAt: typeof t === 'number' ? t : null,
    };
    if (c === 'C1' && typeof i === 'string' && typeof vs === 'string') {
      options.onCoinPrice(i, vs.toUpperCase(), data);
    } else if (c === 'G1' && typeof ta === 'string') {
      options.onTokenPrice(ta, data);
    }
  }

  function connect() {
    socket = new WebSocket(options.url ?? URL, {
      headers: { 'x-cg-pro-api-key': options.apiKey },
    });
    socket.on('open', () => {
      for (const channel of wanted()) send({ command: 'subscribe', identifier: channel });
    });
    socket.on('message', onMessage);
    socket.on('error', options.onError);
    socket.on('close', () => {
      subscribed.clear();
      if (stopped) return;
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, maxDelayMs);
    });
  }

  function add(set: Set<string>, values: string[]) {
    let changed = false;
    for (const value of values) {
      if (!set.has(value) && set.size < MAX_PER_CHANNEL) {
        set.add(value);
        changed = true;
      }
    }
    return changed;
  }

  /** Connects on first use; after that, tells CoinGecko about anything new. */
  function update(channel: string, changed: boolean) {
    if (stopped) return;
    if (!socket) connect();
    else if (!changed) return;
    else if (subscribed.has(channel)) setTokens(channel);
    else send({ command: 'subscribe', identifier: channel });
  }

  return {
    followCoins(ids: string[], currency: string) {
      const newCoins = add(coins, ids);
      const newCurrency = add(currencies, [currency.toLowerCase()]);
      update(COINS, newCoins || newCurrency);
    },
    followTokens(mints: string[]) {
      update(TOKENS, add(tokens, mints));
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    },
  };
}
