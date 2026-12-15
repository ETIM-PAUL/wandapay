import { SOL_COIN_ID, SOL_MINT, type SwapCheck } from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import type { MarketService } from '../market/service';
import { KeyRequiredError } from '../tokens/resolver';
import type { CoinList } from '../tokens/coin-list';
import { LIMITS, type MintFacts, type SwapResult, type TokenFacts } from './assess';

export const SAFETY_TTL_SECONDS = {
  /** Holder shares move slowly. */
  info: 60 * 60,
  /** Powers over a mint can be given up at any time, but rarely are. */
  mint: 5 * 60,
  swap: 60,
  marketCap: 60 * 60,
};

/** Dollar coins whose issuers are meant to be able to freeze them. */
const ISSUERS: Record<string, string> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'Circle',
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'Tether',
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo': 'PayPal',
};

interface TokenInfo {
  top10Percent: number | null;
  honeypot: boolean;
  mintAuthority: boolean | null;
  freezeAuthority: boolean | null;
}

interface InfoResponse {
  data: {
    attributes: {
      holders?: { distribution_percentage?: { top_10?: string | null } } | null;
      is_honeypot?: boolean | string | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
    };
  };
}

export interface SafetyServiceOptions {
  client: CoinGeckoClient;
  cache: Cache;
  coinList: CoinList;
  market: MarketService;
  readMint: (mint: string) => Promise<MintFacts | null>;
  testSwap: (mint: string, usd: number) => Promise<SwapResult>;
  onchain: boolean;
}

export function createSafetyService(options: SafetyServiceOptions) {
  const { client, cache, coinList, market, readMint, testSwap, onchain } = options;

  async function remember<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const entry = await cache.get<{ value: T }>(key);
    if (entry) return entry.value;
    const value = await load();
    await cache.set(key, { value }, ttl);
    return value;
  }

  /** CoinGecko's Token Info. Null when it can't be had: the verdict then says so. */
  async function info(mint: string): Promise<TokenInfo | null> {
    try {
      return await remember(`safety:info:${mint}`, SAFETY_TTL_SECONDS.info, async () => {
        const { data } = await client.get<InfoResponse>(
          `/onchain/networks/solana/tokens/${mint}/info`,
          {},
        );
        const found = data.attributes;
        const top10 = Number(found.holders?.distribution_percentage?.top_10 ?? NaN);
        const yesNo = (value: string | null | undefined) =>
          value === 'yes' ? true : value === 'no' ? false : null;
        return {
          top10Percent: Number.isFinite(top10) ? top10 : null,
          honeypot: found.is_honeypot === true || found.is_honeypot === 'yes',
          mintAuthority: yesNo(found.mint_authority),
          freezeAuthority: yesNo(found.freeze_authority),
        };
      });
    } catch (error) {
      if (error instanceof CoinGeckoError) return null;
      throw error;
    }
  }

  /** Null when unlisted or unavailable, which only makes the verdict stricter. */
  async function marketCap(coinId: string): Promise<number | null> {
    try {
      return await remember(`safety:cap:${coinId}`, SAFETY_TTL_SECONDS.marketCap, async () => {
        const rows = await client.get<{ market_cap: number | null }[]>('/coins/markets', {
          vs_currency: 'usd',
          ids: coinId,
        });
        return rows[0]?.market_cap ?? null;
      });
    } catch (error) {
      if (error instanceof CoinGeckoError) return null;
      throw error;
    }
  }

  async function swapTest(mint: string, usd: number): Promise<SwapResult> {
    const key = `safety:swap:${mint}:${usd}`;
    const cached = await cache.get<SwapResult>(key);
    if (cached) return cached;
    const result = await testSwap(mint, usd);
    // A failed test is worth trying again straight away.
    if (result.status !== 'unknown') await cache.set(key, result, SAFETY_TTL_SECONDS.swap);
    return result;
  }

  return {
    /** Everything the verdict is judged on. */
    async facts(mint: string, usd: number): Promise<TokenFacts> {
      if (!onchain) throw new KeyRequiredError();
      const chain = await remember(`safety:mint:${mint}`, SAFETY_TTL_SECONDS.mint, () =>
        readMint(mint),
      );
      // No liquidity figures means no verdict: an error here must never read as "safe".
      const [summary, found, swap, list] = await Promise.all([
        market.summary(mint),
        info(mint),
        swapTest(mint, usd),
        coinList.get(),
      ]);
      const isSol = mint === SOL_MINT;
      const coinId = isSol ? SOL_COIN_ID : list.byMint.get(mint)?.coinId;
      return {
        issuer: ISSUERS[mint] ?? null,
        marketCapUsd: coinId ? await marketCap(coinId) : null,
        // The chain is the authority. CoinGecko's copy only fills in when the node can't be read.
        chain:
          chain ??
          (found?.mintAuthority != null && found.freezeAuthority != null
            ? {
                canMintMore: found.mintAuthority,
                canFreeze: found.freezeAuthority,
                canSeize: false,
                blocksTransfers: false,
                hasTransferHook: false,
                transferFeePercent: 0,
              }
            : null),
        // Wrapped SOL accounts are mostly pools and programs, so their share means nothing.
        top10Percent: isSol ? 0 : (found?.top10Percent ?? null),
        honeypot: found?.honeypot ?? false,
        market: summary && {
          liquidityUsd: summary.liquidityUsd,
          ageDays: summary.ageDays,
          sellShare: summary.recent?.sellShare ?? null,
        },
        swap,
      };
    },

    /** Share held by the ten biggest wallets, in percent. Null when unknown. */
    async top10(mint: string): Promise<number | null> {
      return (await info(mint))?.top10Percent ?? null;
    },

    /** "Can this be swapped without a big loss?", for payments. */
    async swapCheck(mint: string, usd: number): Promise<SwapCheck> {
      return describeSwap(await swapTest(mint, usd), usd);
    },
  };
}

export function describeSwap(result: SwapResult, usd: number): SwapCheck {
  if (result.status === 'ok') {
    const lossPercent = Math.max(0, result.lossPercent);
    return { usd, lossPercent, ok: lossPercent <= LIMITS.swapLossCaution };
  }
  return { usd, lossPercent: null, ok: result.status === 'unknown' ? null : false };
}

export type SafetyService = ReturnType<typeof createSafetyService>;
