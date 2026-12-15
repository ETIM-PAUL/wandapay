import { createHash } from 'node:crypto';

export interface UsageSnapshot {
  since: string;
  /** Requests actually sent to CoinGecko: these count against the plan. */
  upstreamCalls: number;
  upstreamErrors: number;
  /** Calls held back by our own rate limit guard. */
  throttled: number;
  /** Coin prices answered from the cache, and fetched from CoinGecko. */
  cacheHits: number;
  cacheMisses: number;
  /** Price updates received over the WebSocket. */
  streamUpdates: number;
  /** Upstream calls by endpoint, with ids folded away: which screens cost what. */
  endpoints: Record<string, number>;
  /** Different phones seen today (hashed, in memory only). */
  activeUsersToday: number;
  /** Upstream calls so far today, per phone seen today. Null before anyone is seen. */
  callsPerActiveUserToday: number | null;
}

export type UsageCounter = Exclude<
  keyof UsageSnapshot,
  'since' | 'endpoints' | 'activeUsersToday' | 'callsPerActiveUserToday'
>;

/** `/onchain/networks/solana/tokens/<mint>/info` becomes `/onchain/networks/solana/tokens/:id/info`. */
export function endpointOf(path: string): string {
  return path
    .split('/')
    .map((part) => (part.length > 20 || part.includes(',') || /^\d+$/.test(part) ? ':id' : part))
    .join('/');
}

const DAY = 86_400_000;

/** Counts since this server process started. */
export function createUsage(now: () => number = Date.now) {
  const counts: Omit<UsageSnapshot, 'endpoints' | 'activeUsersToday' | 'callsPerActiveUserToday'> =
    {
      since: new Date(now()).toISOString(),
      upstreamCalls: 0,
      upstreamErrors: 0,
      throttled: 0,
      cacheHits: 0,
      cacheMisses: 0,
      streamUpdates: 0,
    };
  const endpoints: Record<string, number> = {};
  let day = Math.floor(now() / DAY);
  let users = new Set<string>();
  let callsToday = 0;

  const rollOver = () => {
    const today = Math.floor(now() / DAY);
    if (today !== day) {
      day = today;
      users = new Set();
      callsToday = 0;
    }
  };

  return {
    add(counter: UsageCounter, by = 1) {
      counts[counter] += by;
      if (counter === 'upstreamCalls') {
        rollOver();
        callsToday += by;
      }
    },
    endpoint(path: string) {
      const name = endpointOf(path);
      endpoints[name] = (endpoints[name] ?? 0) + 1;
    },
    /** Notes that a phone used the API today. Only a short hash is kept, and only in memory. */
    seen(who: string) {
      rollOver();
      users.add(createHash('sha256').update(who).digest('hex').slice(0, 16));
    },
    snapshot(): UsageSnapshot {
      rollOver();
      return {
        ...counts,
        endpoints: { ...endpoints },
        activeUsersToday: users.size,
        callsPerActiveUserToday: users.size > 0 ? callsToday / users.size : null,
      };
    },
  };
}

export type Usage = ReturnType<typeof createUsage>;
