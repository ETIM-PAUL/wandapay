import {
  type Badge,
  computeRewind,
  findBadges,
  findMoments,
  STABLECOINS,
  type HoldingFacts,
  type Moment,
  type RewindPeriod,
  type RewindStats,
  SOL_COIN_ID,
  SOL_MINT,
} from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import type { CoinList } from '../tokens/coin-list';
import type { WalletService } from '../wallet/service';

const ATH_TTL_SECONDS = 60 * 60;
/** Holdings checked for a record price: the biggest few, to keep CoinGecko calls low. */
const ATH_HOLDINGS = 15;

export interface RewindServiceOptions {
  wallets: WalletService;
  client: CoinGeckoClient;
  coinList: CoinList;
  cache: Cache;
  now?: () => number;
}

export function createRewindService(options: RewindServiceOptions) {
  const { wallets, client, coinList, cache } = options;
  const now = options.now ?? Date.now;

  /** Each token's highest price ever, by token address. Missing when CoinGecko can't say. */
  async function athByMint(mints: string[]): Promise<Map<string, number>> {
    const list = await coinList.get();
    const coinIds = new Map<string, string>();
    for (const mint of mints) {
      const id = mint === SOL_MINT ? SOL_COIN_ID : list.byMint.get(mint)?.coinId;
      if (id) coinIds.set(mint, id);
    }
    if (coinIds.size === 0) return new Map();

    const key = `rewind:ath:${[...coinIds.values()].sort().join(',')}`;
    let rows = await cache.get<{ id: string; ath: number | null }[]>(key);
    if (!rows) {
      try {
        rows = await client.get<{ id: string; ath: number | null }[]>('/coins/markets', {
          vs_currency: 'usd',
          ids: [...coinIds.values()].join(','),
          per_page: String(coinIds.size),
        });
        await cache.set(key, rows, ATH_TTL_SECONDS);
      } catch (error) {
        // No record prices means no all-time-high moments, not a failed recap.
        if (error instanceof CoinGeckoError) return new Map();
        throw error;
      }
    }
    const ath = new Map<string, number>();
    for (const [mint, id] of coinIds) {
      const row = rows.find((entry) => entry.id === id);
      if (row?.ath) ath.set(mint, row.ath);
    }
    return ath;
  }

  return {
    /** Moments only: cheaper than a full recap, and what the notification worker needs. */
    async moments(wallet: string): Promise<Moment[]> {
      const [portfolio, history] = await Promise.all([
        wallets.portfolio(wallet),
        wallets.trades(wallet),
      ]);
      const top = portfolio.holdings.slice(0, ATH_HOLDINGS);
      const ath = await athByMint(top.map((holding) => holding.mint));
      const holdings: HoldingFacts[] = top.map((holding) => ({
        mint: holding.mint,
        symbol: holding.symbol,
        priceUsd: holding.priceUsd,
        valueUsd: holding.valueUsd,
        athUsd: ath.get(holding.mint) ?? null,
      }));
      return findMoments({
        holdings,
        pnl: portfolio.pnl?.tokens ?? [],
        trades: history.trades,
        now: now(),
      });
    },

    /** The recap for a week or the year so far, with this wallet's Moments. */
    async rewind(
      wallet: string,
      period: RewindPeriod,
    ): Promise<{ stats: RewindStats; moments: Moment[]; badges: Badge[] }> {
      const [portfolio, history] = await Promise.all([
        wallets.portfolio(wallet),
        wallets.trades(wallet),
      ]);
      const top = portfolio.holdings.slice(0, ATH_HOLDINGS);
      const ath = await athByMint(top.map((holding) => holding.mint));
      const stats = computeRewind({
        trades: history.trades,
        period,
        now: now(),
        complete: history.complete && (portfolio.pnl?.complete ?? false),
        pnl: portfolio.pnl?.tokens ?? null,
      });
      const moments = findMoments({
        holdings: top.map((holding) => ({
          mint: holding.mint,
          symbol: holding.symbol,
          priceUsd: holding.priceUsd,
          valueUsd: holding.valueUsd,
          athUsd: ath.get(holding.mint) ?? null,
        })),
        pnl: portfolio.pnl?.tokens ?? [],
        trades: history.trades,
        now: now(),
      });
      const total = portfolio.holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0);
      const stable = portfolio.holdings.reduce(
        (sum, h) => sum + (STABLECOINS.has(h.mint) ? (h.valueUsd ?? 0) : 0),
        0,
      );
      const badges = findBadges({
        trades: history.trades,
        stableShare: total > 0 ? stable / total : 0,
        heldMints: portfolio.holdings.map((h) => h.mint),
        now: now(),
      });
      return { stats, moments, badges };
    },
  };
}

export type RewindService = ReturnType<typeof createRewindService>;
