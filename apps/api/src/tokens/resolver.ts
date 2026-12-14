import {
  SOL_COIN_ID,
  SOL_MINT,
  type TokenInput,
  type TokenMatch,
  type TokenRecord,
} from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import { isExitPool } from '../market/exit-tokens';
import type { CoinList, ListedToken, SolanaCoinList } from './coin-list';

export const TOKEN_TTL_SECONDS = {
  /** Name, decimals and logo hardly ever change. */
  record: 24 * 60 * 60,
  /** New tokens appear all the time, so "not found" is forgotten quickly. */
  notFound: 2 * 60,
  search: 60 * 60,
};

const MAX_ALTERNATIVES = 5;
const MAX_RESULTS = 15;

const SOL: TokenRecord = {
  mint: SOL_MINT,
  symbol: 'SOL',
  name: 'Solana',
  decimals: 9,
  logoUrl: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png',
  coinId: SOL_COIN_ID,
};

export interface Resolution {
  token: TokenRecord;
  alternatives: TokenMatch[];
}

/** The token may exist, but looking up unlisted tokens needs an API key. */
export class KeyRequiredError extends Error {
  constructor() {
    super('Looking up tokens CoinGecko does not list needs a CoinGecko API key');
  }
}

interface OnchainTokenAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  image_url: string | null;
  coingecko_coin_id: string | null;
}

interface PoolSearchResponse {
  data?: {
    attributes: { reserve_in_usd: string | null };
    relationships: {
      base_token: { data: { id: string } };
      quote_token: { data: { id: string } };
    };
  }[];
  included?: { id: string; type: string; attributes: OnchainTokenAttributes }[];
}

interface CoinResponse {
  name: string;
  symbol: string;
  image?: { large?: string };
  detail_platforms?: { solana?: { decimal_place: number | null } };
}

export interface TokenResolverOptions {
  client: CoinGeckoClient;
  cache: Cache;
  coinList: CoinList;
  /** True with a demo or paid key: CoinGecko's onchain endpoints need one. */
  onchain: boolean;
}

export function createTokenResolver(options: TokenResolverOptions) {
  const { client, cache, coinList, onchain } = options;

  /** Null when CoinGecko knows no Solana token at this address. */
  async function byMint(mint: string, list: SolanaCoinList): Promise<TokenRecord | null> {
    if (mint === SOL_MINT) return SOL;
    const key = `tokens:mint:${mint}`;
    const cached = await cache.get<{ token: TokenRecord | null }>(key);
    if (cached) return cached.token;

    const listed = list.byMint.get(mint);
    let token = onchain ? await fromOnchain(mint, listed) : null;
    if (!token && listed) token = await fromCoin(listed);
    if (!token && !onchain) throw new KeyRequiredError();

    const ttl = token ? TOKEN_TTL_SECONDS.record : TOKEN_TTL_SECONDS.notFound;
    await cache.set(key, { token }, ttl);
    return token;
  }

  async function fromOnchain(mint: string, listed?: ListedToken): Promise<TokenRecord | null> {
    try {
      const { data } = await client.get<{ data: { attributes: OnchainTokenAttributes } }>(
        `/onchain/networks/solana/tokens/${mint}`,
        {},
      );
      const token = data.attributes;
      // Payments need the exact decimals, so a record without them is no record.
      if (typeof token.decimals !== 'number') return null;
      return {
        mint,
        symbol: token.symbol,
        name: token.name,
        decimals: token.decimals,
        logoUrl: logo(token.image_url),
        coinId: listed?.coinId ?? token.coingecko_coin_id ?? null,
      };
    } catch (error) {
      if (error instanceof CoinGeckoError && error.kind === 'notFound') return null;
      throw error;
    }
  }

  async function fromCoin(listed: ListedToken): Promise<TokenRecord | null> {
    const coin = await client.get<CoinResponse>(`/coins/${encodeURIComponent(listed.coinId)}`, {
      localization: 'false',
      tickers: 'false',
      market_data: 'false',
      community_data: 'false',
      developer_data: 'false',
    });
    const decimals = coin.detail_platforms?.solana?.decimal_place;
    if (typeof decimals !== 'number') return null;
    return {
      mint: listed.mint,
      symbol: coin.symbol.toUpperCase(),
      name: coin.name,
      decimals,
      logoUrl: logo(coin.image?.large),
      coinId: listed.coinId,
    };
  }

  /** Coin IDs in CoinGecko's search order, which puts the biggest market cap first. */
  async function searchRanking(query: string): Promise<string[]> {
    const key = `tokens:search:${query}`;
    let ids = await cache.get<string[]>(key);
    if (!ids) {
      const response = await client.get<{ coins?: { id: string }[] }>('/search', { query });
      ids = (response.coins ?? []).map((coin) => coin.id);
      await cache.set(key, ids, TOKEN_TTL_SECONDS.search);
    }
    return ids;
  }

  /** Listed coins a ticker or ID could mean, best first. */
  async function listedMatches(
    input: { kind: 'symbol'; symbol: string } | { kind: 'word'; word: string },
    list: SolanaCoinList,
  ): Promise<ListedToken[]> {
    const text = input.kind === 'symbol' ? input.symbol : input.word;
    const matches = [...(list.bySymbol.get(text) ?? [])];
    const sameId = input.kind === 'word' ? list.byId.get(text) : undefined;
    if (sameId && !matches.includes(sameId)) matches.push(sameId);
    if (matches.length < 2) return matches;

    const ranking = await searchRanking(text);
    const rank = (token: ListedToken) => {
      const at = ranking.indexOf(token.coinId);
      return at < 0 ? ranking.length : at;
    };
    return matches.sort((a, b) => rank(a) - rank(b));
  }

  /** Unlisted tokens that fit, the one with the most money in its pools first. */
  async function poolMatches(
    query: string,
    fits: (token: OnchainTokenAttributes) => boolean,
  ): Promise<TokenMatch[]> {
    if (!onchain) throw new KeyRequiredError();
    const response = await client.get<PoolSearchResponse>('/onchain/search/pools', {
      query,
      network: 'solana',
      include: 'base_token',
    });
    const tokens = new Map(
      (response.included ?? [])
        .filter((item) => item.type === 'token')
        .map((item) => [item.id, item.attributes]),
    );
    const liquidity = new Map<string, number>();
    for (const pool of response.data ?? []) {
      const id = pool.relationships.base_token.data.id;
      const token = tokens.get(id);
      if (!token || !fits(token)) continue;
      // A made-up pair could otherwise put a copycat at the top.
      if (!isExitPool(pool.relationships, token.address)) continue;
      liquidity.set(id, (liquidity.get(id) ?? 0) + Number(pool.attributes.reserve_in_usd ?? 0));
    }
    return [...liquidity]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => {
        const token = tokens.get(id)!;
        return {
          mint: token.address,
          symbol: token.symbol,
          name: token.name,
          coinId: token.coingecko_coin_id,
        };
      });
  }

  /** The unlisted tokens with exactly this ticker. */
  const byTicker = (symbol: string) =>
    poolMatches(symbol, (token) => token.symbol.toLowerCase() === symbol);

  return {
    /** Tokens whose name or ticker matches what is being typed. */
    async search(raw: string): Promise<TokenMatch[]> {
      const query = raw.trim().toLowerCase();
      const list = await coinList.get();
      // CoinGecko's search matches names and tickers and puts the biggest first.
      const listed = (await searchRanking(query)).flatMap((id): TokenMatch[] => {
        if (id === SOL_COIN_ID) return [SOL];
        const found = list.byId.get(id);
        return found ? [{ ...found, symbol: found.symbol.toUpperCase() }] : [];
      });

      let unlisted: TokenMatch[] = [];
      if (onchain && listed.length < MAX_RESULTS) {
        try {
          unlisted = await poolMatches(query, (token) =>
            [token.symbol, token.name].some((text) => text.toLowerCase().startsWith(query)),
          );
        } catch (error) {
          // The listed results are still worth showing.
          if (!(error instanceof CoinGeckoError) || listed.length === 0) throw error;
        }
      }

      const seen = new Set<string>();
      return [...listed, ...unlisted]
        .filter(({ mint }) => !seen.has(mint) && seen.add(mint))
        .slice(0, MAX_RESULTS)
        .map(({ mint, symbol, name, coinId }) => ({ mint, symbol, name, coinId }));
    },

    /** Null when nothing on Solana matches. */
    async resolve(input: TokenInput): Promise<Resolution | null> {
      // Native SOL is not in the coin list's Solana addresses, and copycats use its ticker.
      if (
        (input.kind === 'symbol' && input.symbol === 'sol') ||
        (input.kind === 'word' && (input.word === 'sol' || input.word === SOL_COIN_ID)) ||
        (input.kind === 'coinId' && input.coinId === SOL_COIN_ID) ||
        (input.kind === 'mint' && input.mint === SOL_MINT)
      ) {
        return { token: SOL, alternatives: [] };
      }

      const list = await coinList.get();
      let matches: TokenMatch[];
      if (input.kind === 'mint') {
        const token = await byMint(input.mint, list);
        return token && { token, alternatives: [] };
      } else if (input.kind === 'coinId') {
        const listed = list.byId.get(input.coinId);
        matches = listed ? [listed] : [];
      } else {
        const listed = await listedMatches(input, list);
        matches = listed.length
          ? listed.map((match) => ({ ...match, symbol: match.symbol.toUpperCase() }))
          : await byTicker(input.kind === 'symbol' ? input.symbol : input.word);
      }

      const [best, ...others] = matches;
      if (!best) return null;
      const token = await byMint(best.mint, list);
      if (!token) return null;
      return {
        token,
        alternatives: others
          .slice(0, MAX_ALTERNATIVES)
          .map(({ mint, symbol, name, coinId }) => ({ mint, symbol, name, coinId })),
      };
    },
  };
}

/** CoinGecko uses a "missing.png" placeholder; the app draws its own instead. */
function logo(url: string | null | undefined): string | null {
  return url && url.startsWith('https://') && !url.includes('missing') ? url : null;
}

export type TokenResolver = ReturnType<typeof createTokenResolver>;
