import type { RwaAsset, RwaToken, RwaType } from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';

export const RWA_TTL_SECONDS = {
  assets: 5 * 60,
  /** Which tokens track an asset changes rarely. */
  tokens: 24 * 60 * 60,
  onchain: 60,
};

/** The biggest assets looked at. */
const ASSET_LIMIT = 40;
/** Longest one request spends finding tokens; the next one carries on. */
const DISCOVERY_BUDGET_MS = 8_000;
/** Further than this from the average, a token is not measuring the same amount. */
const COMPARABLE_PERCENT = 25;

interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  asset_type: RwaType;
  tokenized_market_data: {
    current_price: number | null;
    price_change_percentage_24h: number | null;
  } | null;
}

interface AssetResponse {
  tokens?: {
    symbol: string;
    name: string;
    platforms?: { solana?: string };
    issuer_details?: { name?: string };
  }[];
}

type Listed = Pick<RwaToken, 'mint' | 'symbol' | 'name' | 'issuer'>;

interface Onchain {
  priceUsd: number | null;
  liquidityUsd: number | null;
}

const number = (value: string | null | undefined) => {
  const parsed = value == null ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function premium(price: number | null, average: number | null): number | null {
  if (price === null || !average) return null;
  const percent = (price / average - 1) * 100;
  return Math.abs(percent) <= COMPARABLE_PERCENT ? percent : null;
}

export interface RwaServiceOptions {
  client: CoinGeckoClient;
  cache: Cache;
  /** True with a demo or paid key: prices and liquidity come from the onchain endpoints. */
  onchain: boolean;
  now?: () => number;
}

export function createRwaService({ client, cache, onchain, now = Date.now }: RwaServiceOptions) {
  async function remember<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const cached = await cache.get<T>(key);
    if (cached !== undefined) return cached;
    const value = await load();
    await cache.set(key, value, ttl);
    return value;
  }

  const topAssets = () =>
    remember('rwa:assets', RWA_TTL_SECONDS.assets, () =>
      client.get<MarketRow[]>('/rwas/markets', {
        order: 'market_cap_desc',
        per_page: String(ASSET_LIMIT),
      }),
    );

  const solanaTokens = (id: string) =>
    remember<Listed[]>(`rwa:tokens:${id}`, RWA_TTL_SECONDS.tokens, async () => {
      const asset = await client.get<AssetResponse>(`/rwas/${encodeURIComponent(id)}`, {
        tokens: 'true',
      });
      return (asset.tokens ?? []).flatMap((token) => {
        const mint = token.platforms?.solana;
        return mint
          ? [
              {
                mint,
                symbol: token.symbol.toUpperCase(),
                name: token.name,
                issuer: token.issuer_details?.name ?? null,
              },
            ]
          : [];
      });
    });

  /** Each asset's Solana tokens, as far as the time and the plan's rate limit allow. */
  async function discover(rows: MarketRow[]) {
    const deadline = now() + DISCOVERY_BUDGET_MS;
    const found = new Map<string, Listed[]>();
    let stopped = false;
    for (const { id } of rows) {
      const cached = await cache.get<Listed[]>(`rwa:tokens:${id}`);
      if (cached) found.set(id, cached);
      else if (!stopped && now() < deadline) {
        try {
          found.set(id, await solanaTokens(id));
        } catch (error) {
          if (!(error instanceof CoinGeckoError)) throw error;
          // Throttled: leave the rest for the next request. Anything else skips just this one.
          stopped = error.kind === 'throttled';
        }
      }
    }
    return found;
  }

  /** Price and liquidity of up to 30 tokens per call, and which tokens were actually looked up. */
  async function quotes(mints: string[]) {
    const found = new Map<string, Onchain>();
    const checked = new Set<string>();
    if (!onchain) return { found, checked };
    for (let at = 0; at < mints.length; at += 30) {
      const batch = mints.slice(at, at + 30);
      try {
        const rows = await remember(`rwa:onchain:${batch.join()}`, RWA_TTL_SECONDS.onchain, () =>
          client
            .get<{
              data: {
                attributes: {
                  address: string;
                  price_usd: string | null;
                  total_reserve_in_usd: string | null;
                };
              }[];
            }>(`/onchain/networks/solana/tokens/multi/${batch.join(',')}`, {})
            .then((response) => response.data.map(({ attributes }) => attributes)),
        );
        for (const mint of batch) checked.add(mint);
        for (const row of rows) {
          found.set(row.address, {
            priceUsd: number(row.price_usd),
            liquidityUsd: number(row.total_reserve_in_usd),
          });
        }
      } catch (error) {
        // The assets are still worth listing without their Solana prices.
        if (!(error instanceof CoinGeckoError)) throw error;
      }
    }
    return { found, checked };
  }

  return {
    async list(): Promise<{ assets: RwaAsset[]; complete: boolean }> {
      const rows = await topAssets();
      const tokens = await discover(rows);
      const mints = [...tokens.values()].flat().map((token) => token.mint);
      const { found: prices, checked } = await quotes(mints);
      /** Looked up, and nowhere to trade it: there is nothing to show for such a token. */
      const noMarket = (mint: string) =>
        checked.has(mint) && !prices.get(mint)?.priceUsd && !prices.get(mint)?.liquidityUsd;

      const assets = rows.flatMap((row): RwaAsset[] => {
        const listed = tokens.get(row.id)?.filter((token) => !noMarket(token.mint));
        if (!listed?.length) return [];
        const priceUsd = row.tokenized_market_data?.current_price ?? null;
        return [
          {
            id: row.id,
            symbol: row.symbol.toUpperCase(),
            name: row.name,
            type: row.asset_type,
            priceUsd,
            change24h: row.tokenized_market_data?.price_change_percentage_24h ?? null,
            tokens: listed
              .map((token) => {
                const quote = prices.get(token.mint);
                return {
                  ...token,
                  priceUsd: quote?.priceUsd ?? null,
                  premiumPercent: premium(quote?.priceUsd ?? null, priceUsd),
                  liquidityUsd: quote?.liquidityUsd ?? null,
                };
              })
              // The deepest market first: it is the one worth buying.
              .sort((a, b) => (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1)),
          },
        ];
      });
      return { assets, complete: tokens.size === rows.length };
    },
  };
}

export type RwaService = ReturnType<typeof createRwaService>;
