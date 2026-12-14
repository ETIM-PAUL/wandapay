import type { TokenPnl, WalletTrade } from '@wandapay/shared';

import type { CoinGeckoClient } from '../coingecko/client';

/** CoinGecko's wallet endpoints give at most this much history in one window. */
const TRADE_WINDOW_SECONDS = 30 * 24 * 60 * 60;

interface PnlResponse {
  data: {
    attributes: {
      total_realized_pnl_usd: number | string | null;
      total_unrealized_pnl_usd: number | string | null;
      token_stats: {
        address: string;
        symbol: string | null;
        realized_pnl_usd: number | string | null;
        unrealized_pnl_usd: number | string | null;
        total_buy_usd: number | string | null;
        total_sell_usd: number | string | null;
        total_buy_count: number | null;
        total_sell_count: number | null;
      }[];
    };
  };
}

interface TradesResponse {
  data: {
    attributes: {
      tx_hash: string;
      block_timestamp: string;
      from_token_address: string;
      to_token_address: string;
      from_token_amount: number | string;
      to_token_amount: number | string;
      volume_in_usd: number | string | null;
    };
  }[];
  meta?: { next_cursor?: string | null };
}

const number = (value: number | string | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** CoinGecko's own wallet figures. These need the Analyst plan or above. */
export function createWalletApi(client: CoinGeckoClient, now: () => number = Date.now) {
  return {
    async pnl(wallet: string) {
      const { data } = await client.get<PnlResponse>(`/onchain/wallets/${wallet}/pnl`, {
        networks: 'solana',
        per_page: '300',
      });
      const tokens: TokenPnl[] = data.attributes.token_stats.map((row) => ({
        mint: row.address,
        symbol: row.symbol,
        realizedUsd: number(row.realized_pnl_usd),
        unrealizedUsd: number(row.unrealized_pnl_usd),
        boughtUsd: number(row.total_buy_usd),
        soldUsd: number(row.total_sell_usd),
        buys: number(row.total_buy_count),
        sells: number(row.total_sell_count),
        partial: false,
      }));
      return {
        realizedUsd: number(data.attributes.total_realized_pnl_usd),
        unrealizedUsd: number(data.attributes.total_unrealized_pnl_usd),
        tokens,
      };
    },

    /** The last 30 days of trades, newest first. */
    async trades(wallet: string) {
      const to = Math.floor(now() / 1000);
      const response = await client.get<TradesResponse>(
        `/onchain/networks/solana/wallets/${wallet}/trades`,
        { from: String(to - TRADE_WINDOW_SECONDS), to: String(to), per_page: '300' },
      );
      const trades: WalletTrade[] = response.data.map(({ attributes: a }) => ({
        signature: a.tx_hash,
        time: a.block_timestamp,
        from: { mint: a.from_token_address, symbol: null, amount: number(a.from_token_amount) },
        to: { mint: a.to_token_address, symbol: null, amount: number(a.to_token_amount) },
        valueUsd: a.volume_in_usd === null ? null : number(a.volume_in_usd),
      }));
      trades.sort((a, b) => b.time.localeCompare(a.time));
      return { trades, complete: !response.meta?.next_cursor };
    },
  };
}

export type WalletApi = ReturnType<typeof createWalletApi>;
