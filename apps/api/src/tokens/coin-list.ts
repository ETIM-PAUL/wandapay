import { isSolanaAddress } from '@wandapay/shared';

import type { Cache } from '../cache';
import type { CoinGeckoClient } from '../coingecko/client';

/** A CoinGecko-listed coin that lives on Solana. */
export interface ListedToken {
  coinId: string;
  symbol: string;
  name: string;
  mint: string;
}

export interface SolanaCoinList {
  byMint: Map<string, ListedToken>;
  byId: Map<string, ListedToken>;
  bySymbol: Map<string, ListedToken[]>;
}

interface CoinListRow {
  id: string;
  symbol: string;
  name: string;
  platforms?: { solana?: string | null };
}

/** New listings show up within this long. */
export const COIN_LIST_TTL_SECONDS = 6 * 60 * 60;

export function createCoinList(
  client: CoinGeckoClient,
  cache: Cache,
  now: () => number = Date.now,
) {
  let built: { list: SolanaCoinList; until: number } | undefined;
  let loading: Promise<SolanaCoinList> | undefined;

  async function load(): Promise<SolanaCoinList> {
    let tokens = await cache.get<ListedToken[]>('tokens:list');
    if (!tokens) {
      const rows = await client.get<CoinListRow[]>('/coins/list', { include_platform: 'true' });
      tokens = rows.flatMap((row) => {
        const mint = row.platforms?.solana?.trim();
        return mint && isSolanaAddress(mint)
          ? [{ coinId: row.id, symbol: row.symbol.toLowerCase(), name: row.name, mint }]
          : [];
      });
      await cache.set('tokens:list', tokens, COIN_LIST_TTL_SECONDS);
    }

    const list: SolanaCoinList = { byMint: new Map(), byId: new Map(), bySymbol: new Map() };
    for (const token of tokens) {
      if (!list.byMint.has(token.mint)) list.byMint.set(token.mint, token);
      list.byId.set(token.coinId, token);
      list.bySymbol.set(token.symbol, [...(list.bySymbol.get(token.symbol) ?? []), token]);
    }
    built = { list, until: now() + COIN_LIST_TTL_SECONDS * 1000 };
    return list;
  }

  return {
    async get(): Promise<SolanaCoinList> {
      if (built && built.until > now()) return built.list;
      loading ??= load().finally(() => (loading = undefined));
      try {
        return await loading;
      } catch (error) {
        // An old list is better than none.
        if (built) return built.list;
        throw error;
      }
    },
  };
}

export type CoinList = ReturnType<typeof createCoinList>;
