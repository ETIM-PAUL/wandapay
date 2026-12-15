import type { Usage } from './usage';

export type CoinGeckoPlan = 'keyless' | 'demo' | 'pro';

export interface CoinGeckoSettings {
  plan: CoinGeckoPlan;
  apiKey?: string;
  /** Most requests we let out in any 60 seconds. */
  callsPerMinute: number;
  /** Most requests we let out in a UTC day, so a monthly plan is never used up early. */
  callsPerDay?: number;
}

/**
 * `throttled`: our guard or CoinGecko's limit said no. `unsupported`: CoinGecko rejected the
 * request. `notFound`: CoinGecko has no such record. `unavailable`: CoinGecko could not be reached
 * or answered with an error.
 */
export type CoinGeckoErrorKind = 'throttled' | 'unsupported' | 'notFound' | 'unavailable';

export class CoinGeckoError extends Error {
  constructor(
    readonly kind: CoinGeckoErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const BASE_URL: Record<CoinGeckoPlan, string> = {
  keyless: 'https://api.coingecko.com/api/v3',
  demo: 'https://api.coingecko.com/api/v3',
  pro: 'https://pro-api.coingecko.com/api/v3',
};

/** The key travels in a header, so it never shows up in a logged URL. */
const KEY_HEADER: Record<CoinGeckoPlan, string | undefined> = {
  keyless: undefined,
  demo: 'x-cg-demo-api-key',
  pro: 'x-cg-pro-api-key',
};

export interface CoinGeckoClientOptions extends CoinGeckoSettings {
  usage: Usage;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export function createCoinGeckoClient(options: CoinGeckoClientOptions) {
  const { usage, now = Date.now, timeoutMs = 8_000 } = options;
  const doFetch = options.fetch ?? fetch;
  const sent: number[] = [];
  let day = Math.floor(now() / 86_400_000);
  let sentToday = 0;
  let blockedUntil = 0;

  function takeSlot() {
    const at = now();
    while (sent.length > 0 && at - sent[0]! >= 60_000) sent.shift();
    const today = Math.floor(at / 86_400_000);
    if (today !== day) {
      day = today;
      sentToday = 0;
    }
    const spent = options.callsPerDay !== undefined && sentToday >= options.callsPerDay;
    if (at < blockedUntil || sent.length >= options.callsPerMinute || spent) {
      usage.add('throttled');
      throw new CoinGeckoError('throttled', 'CoinGecko rate limit reached');
    }
    sent.push(at);
    sentToday += 1;
  }

  return {
    async get<T>(path: string, query: Record<string, string>): Promise<T> {
      takeSlot();
      const url = `${BASE_URL[options.plan]}${path}?${new URLSearchParams(query)}`;
      const headers: Record<string, string> = { accept: 'application/json' };
      const keyHeader = KEY_HEADER[options.plan];
      if (keyHeader && options.apiKey) headers[keyHeader] = options.apiKey;

      usage.add('upstreamCalls');
      usage.endpoint(path);
      let response: Response;
      try {
        response = await doFetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      } catch {
        usage.add('upstreamErrors');
        throw new CoinGeckoError('unavailable', 'CoinGecko could not be reached');
      }

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after')) || 60;
        blockedUntil = now() + retryAfter * 1000;
        usage.add('upstreamErrors');
        throw new CoinGeckoError('throttled', 'CoinGecko answered 429');
      }
      if (!response.ok) {
        usage.add('upstreamErrors');
        const kind =
          response.status === 400
            ? 'unsupported'
            : response.status === 404
              ? 'notFound'
              : 'unavailable';
        throw new CoinGeckoError(kind, `CoinGecko answered ${response.status}`);
      }
      try {
        return (await response.json()) as T;
      } catch {
        usage.add('upstreamErrors');
        throw new CoinGeckoError('unavailable', 'CoinGecko sent an unreadable answer');
      }
    },
  };
}

export type CoinGeckoClient = ReturnType<typeof createCoinGeckoClient>;
