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
}

export type UsageCounter = Exclude<keyof UsageSnapshot, 'since'>;

/** Counts since this server process started. */
export function createUsage() {
  const counts: UsageSnapshot = {
    since: new Date().toISOString(),
    upstreamCalls: 0,
    upstreamErrors: 0,
    throttled: 0,
    cacheHits: 0,
    cacheMisses: 0,
    streamUpdates: 0,
  };
  return {
    add(counter: UsageCounter, by = 1) {
      counts[counter] += by;
    },
    snapshot: (): UsageSnapshot => ({ ...counts }),
  };
}

export type Usage = ReturnType<typeof createUsage>;
