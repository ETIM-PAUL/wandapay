import type {
  Candle,
  ChartRange,
  LiquiditySummary,
  PoolSummary,
  TradeFlow,
} from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import { isExitPool } from './exit-tokens';
import { KeyRequiredError } from '../tokens/resolver';

export const MARKET_TTL_SECONDS = {
  pools: 60,
  trades: 60,
  chart: { '1D': 60, '1W': 5 * 60, '1M': 30 * 60, '1Y': 60 * 60 } satisfies Record<
    ChartRange,
    number
  >,
  /** How long an old answer is kept to serve when CoinGecko can't be reached. */
  stale: 15 * 60,
};

/** Candle size and count behind each chart range. */
const CHARTS: Record<ChartRange, { timeframe: string; aggregate: number; limit: number }> = {
  '1D': { timeframe: 'minute', aggregate: 15, limit: 96 },
  '1W': { timeframe: 'hour', aggregate: 1, limit: 168 },
  '1M': { timeframe: 'hour', aggregate: 4, limit: 180 },
  '1Y': { timeframe: 'day', aggregate: 1, limit: 365 },
};

const TOP_POOLS = 5;

interface PoolRow {
  attributes: {
    address: string;
    name: string;
    pool_created_at: string | null;
    reserve_in_usd: string | null;
    volume_usd?: { h24?: string | null };
    transactions?: {
      h24?: { buys?: number; sells?: number; buyers?: number; sellers?: number };
    };
  };
  relationships: {
    base_token: { data: { id: string } };
    quote_token: { data: { id: string } };
    dex?: { data: { id: string } };
  };
}

interface TradeRow {
  attributes: {
    to_token_address: string;
    from_token_address: string;
    volume_in_usd: string | null;
    block_timestamp: string;
  };
}

interface Pools {
  pools: PoolSummary[];
  activity24h: LiquiditySummary['activity24h'];
}

export interface MarketServiceOptions {
  client: CoinGeckoClient;
  cache: Cache;
  /** True with a demo or paid key: every figure here comes from the onchain endpoints. */
  onchain: boolean;
  now?: () => number;
}

export function createMarketService(options: MarketServiceOptions) {
  const { client, cache, onchain, now = Date.now } = options;
  const inFlight = new Map<string, Promise<unknown>>();

  /** One upstream call per key at a time; an old answer beats an error. */
  async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const entry = await cache.get<{ value: T; freshUntil: number }>(key);
    if (entry && entry.freshUntil > now()) return entry.value;

    let pending = inFlight.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = load()
        .then(async (value) => {
          const keep = Math.max(ttl, MARKET_TTL_SECONDS.stale);
          await cache.set(key, { value, freshUntil: now() + ttl * 1000 }, keep);
          return value;
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
    }
    try {
      return await pending;
    } catch (error) {
      if (entry && error instanceof CoinGeckoError) return entry.value;
      throw error;
    }
  }

  /** The token's pools against major tokens, deepest first. Empty when there are none. */
  function pools(mint: string): Promise<Pools> {
    if (!onchain) throw new KeyRequiredError();
    return cached(`market:pools:${mint}`, MARKET_TTL_SECONDS.pools, async () => {
      let rows: PoolRow[];
      try {
        const response = await client.get<{ data: PoolRow[] }>(
          `/onchain/networks/solana/tokens/${mint}/pools`,
          // By trades, not by size: a big token's largest "pools" are often all fakes.
          { sort: 'h24_tx_count_desc' },
        );
        rows = response.data.filter((row) => isExitPool(row.relationships, mint));
      } catch (error) {
        if (!(error instanceof CoinGeckoError) || error.kind !== 'notFound') throw error;
        rows = [];
      }

      const activity24h = { buys: 0, sells: 0, buyers: 0, sellers: 0 };
      for (const { attributes, relationships } of rows) {
        const h24 = attributes.transactions?.h24;
        // A pool counts buys and sells of its base token, so flip them when ours is the quote.
        const isBase = relationships.base_token.data.id === `solana_${mint}`;
        activity24h.buys += (isBase ? h24?.buys : h24?.sells) ?? 0;
        activity24h.sells += (isBase ? h24?.sells : h24?.buys) ?? 0;
        activity24h.buyers += (isBase ? h24?.buyers : h24?.sellers) ?? 0;
        activity24h.sellers += (isBase ? h24?.sellers : h24?.buyers) ?? 0;
      }

      return {
        pools: rows
          .map(({ attributes, relationships }) => ({
            address: attributes.address,
            name: attributes.name,
            dex: relationships.dex?.data.id ?? null,
            liquidityUsd: amount(attributes.reserve_in_usd),
            volume24hUsd: amount(attributes.volume_usd?.h24),
            createdAt: attributes.pool_created_at,
          }))
          .sort((a, b) => b.liquidityUsd - a.liquidityUsd),
        activity24h,
      };
    });
  }

  function tradeFlow(mint: string, pool: string): Promise<TradeFlow | null> {
    return cached(`market:trades:${pool}:${mint}`, MARKET_TTL_SECONDS.trades, async () => {
      const { data } = await client.get<{ data: TradeRow[] }>(
        `/onchain/networks/solana/pools/${pool}/trades`,
        { token: mint },
      );
      let buys = 0;
      let sells = 0;
      let trades = 0;
      const times: string[] = [];
      for (const { attributes } of data) {
        // Which way our token moved is the one thing that can't be misread.
        const bought = attributes.to_token_address === mint;
        if (!bought && attributes.from_token_address !== mint) continue;
        if (bought) buys += amount(attributes.volume_in_usd);
        else sells += amount(attributes.volume_in_usd);
        trades += 1;
        times.push(attributes.block_timestamp);
      }
      if (buys + sells === 0) return null;
      times.sort();
      return {
        trades,
        buyVolumeUsd: buys,
        sellVolumeUsd: sells,
        sellShare: sells / (buys + sells),
        from: times[0]!,
        to: times.at(-1)!,
      };
    });
  }

  return {
    /** Null when the token has no pool against a major token. */
    async summary(mint: string): Promise<LiquiditySummary | null> {
      const { pools: found, activity24h } = await pools(mint);
      const deepest = found[0];
      if (!deepest) return null;

      let recent: TradeFlow | null = null;
      try {
        recent = await tradeFlow(mint, deepest.address);
      } catch (error) {
        // The rest of the summary is still worth showing.
        if (!(error instanceof CoinGeckoError)) throw error;
      }

      const oldestPoolAt =
        found.flatMap((pool) => (pool.createdAt ? [pool.createdAt] : [])).sort()[0] ?? null;
      return {
        mint,
        liquidityUsd: found.reduce((sum, pool) => sum + pool.liquidityUsd, 0),
        volume24hUsd: found.reduce((sum, pool) => sum + pool.volume24hUsd, 0),
        poolsCounted: found.length,
        oldestPoolAt,
        ageDays: oldestPoolAt
          ? Math.max(0, Math.floor((now() - Date.parse(oldestPoolAt)) / 86_400_000))
          : null,
        topPools: found.slice(0, TOP_POOLS),
        activity24h,
        recent,
      };
    },

    /** Price history from the deepest pool, oldest first. Null when the token has no pools. */
    async chart(mint: string, range: ChartRange): Promise<Candle[] | null> {
      const deepest = (await pools(mint)).pools[0];
      if (!deepest) return null;
      const { timeframe, aggregate, limit } = CHARTS[range];
      return cached(
        `market:chart:${deepest.address}:${mint}:${range}`,
        MARKET_TTL_SECONDS.chart[range],
        async () => {
          const { data } = await client.get<{ data: { attributes: { ohlcv_list: number[][] } } }>(
            `/onchain/networks/solana/pools/${deepest.address}/ohlcv/${timeframe}`,
            {
              aggregate: String(aggregate),
              limit: String(limit),
              currency: 'usd',
              token: mint,
            },
          );
          return data.attributes.ohlcv_list
            .map(([time = 0, open = 0, high = 0, low = 0, close = 0, volume = 0]) => ({
              time,
              open,
              high,
              low,
              close,
              volume,
            }))
            .sort((a, b) => a.time - b.time);
        },
      );
    },
  };
}

/** CoinGecko sends amounts as strings, sometimes null. */
function amount(value: string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export type MarketService = ReturnType<typeof createMarketService>;
