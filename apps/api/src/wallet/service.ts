import {
  type Holding,
  SOL_MINT,
  type WalletPnl,
  type WalletSource,
  type WalletTrade,
} from '@wandapay/shared';

import type { Cache } from '../cache';
import { type CoinGeckoClient, CoinGeckoError } from '../coingecko/client';
import type { LocalPrices } from '../pricing/local-price';
import type { CoinList } from '../tokens/coin-list';
import { type Movement, type ParsedTransaction, readBalances, readMovement } from './chain';
import type { WalletApi } from './coingecko';
import { priceMovement, profitAndLoss } from './pnl';
import { type Rpc, RpcError } from './rpc';

export const WALLET_TTL_SECONDS = {
  balances: 30,
  signatures: 60,
  /** A confirmed transaction never changes, so history builds up per wallet. */
  movement: 30 * 24 * 60 * 60,
  solHistory: 5 * 60,
  names: 24 * 60 * 60,
  api: 5 * 60,
};

/** The newest transactions read for one wallet. */
export const HISTORY_LIMIT = 200;
/** Longest one request spends loading history; the next one carries on. */
const HISTORY_BUDGET_MS = 20_000;
const PARALLEL = 3;
/** Refusals in a row before leaving the rest for the next request. */
const THROTTLE_RETRIES = 10;
const THROTTLE_WAIT_MS = 1_000;
/** The newest transaction format we accept. A node refuses any newer than this outright. */
const TRANSACTION_VERSION = 1;
/** Unlisted tokens looked up onchain per wallet, to keep spam airdrops from using up the plan. */
const LOOKUP_LIMIT = 90;

type Name = { symbol: string | null; name: string | null };

export interface WalletServiceOptions {
  rpc: Rpc;
  client: CoinGeckoClient;
  cache: Cache;
  coinList: CoinList;
  prices: LocalPrices;
  /** Set on a paid plan. A plan without wallet access falls back to the chain. */
  api?: WalletApi;
  /** True with a demo or paid key: names and prices for unlisted tokens. */
  onchain: boolean;
  now?: () => number;
  wait?: (ms: number) => Promise<unknown>;
}

export function createWalletService(options: WalletServiceOptions) {
  const { rpc, client, cache, coinList, prices, api, onchain, now = Date.now } = options;
  const wait = options.wait ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));

  async function remember<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const entry = await cache.get<{ value: T }>(key);
    if (entry) return entry.value;
    const value = await load();
    await cache.set(key, { value }, ttl);
    return value;
  }

  const balances = (wallet: string) =>
    remember(`wallet:balances:${wallet}`, WALLET_TTL_SECONDS.balances, () =>
      readBalances(rpc, wallet),
    );

  /** What the wallet's recent transactions moved, oldest first. */
  async function history(wallet: string) {
    const signatures = await remember(
      `wallet:signatures:${wallet}`,
      WALLET_TTL_SECONDS.signatures,
      async () => {
        const rows = await rpc<{ signature: string; err: unknown }[]>('getSignaturesForAddress', [
          wallet,
          { limit: HISTORY_LIMIT },
        ]);
        return { total: rows.length, ok: rows.filter((r) => !r.err).map((r) => r.signature) };
      },
    );

    const found = new Map<string, Movement | null>();
    const missing: string[] = [];
    await Promise.all(
      signatures.ok.map(async (signature) => {
        const entry = await cache.get<{ value: Movement | null }>(
          `wallet:tx:${wallet}:${signature}`,
        );
        if (entry) found.set(signature, entry.value);
        else missing.push(signature);
      }),
    );

    // Newest first, so a part-loaded history holds the recent trades.
    missing.sort((a, b) => signatures.ok.indexOf(a) - signatures.ok.indexOf(b));
    const deadline = now() + HISTORY_BUDGET_MS;
    let stopped = false;
    let refusals = 0;
    const load = async () => {
      while (!stopped && missing.length > 0 && now() < deadline) {
        const signature = missing.shift()!;
        try {
          const tx = await rpc<ParsedTransaction | null>('getTransaction', [
            signature,
            { encoding: 'jsonParsed', maxSupportedTransactionVersion: TRANSACTION_VERSION },
          ]);
          refusals = 0;
          if (!tx) continue;
          const movement = readMovement(wallet, signature, tx);
          found.set(signature, movement);
          const key = `wallet:tx:${wallet}:${signature}`;
          await cache.set(key, { value: movement }, WALLET_TTL_SECONDS.movement);
        } catch (error) {
          if (!(error instanceof RpcError)) throw error;
          // Any other failure loses only this one; the next request tries it again.
          if (!error.throttled) continue;
          missing.unshift(signature);
          const pause = error.retryAfterMs ?? THROTTLE_WAIT_MS;
          if (++refusals > THROTTLE_RETRIES || now() + pause >= deadline) stopped = true;
          else await wait(pause);
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, load));

    return {
      movements: signatures.ok.toReversed().flatMap((signature) => found.get(signature) ?? []),
      complete: signatures.total < HISTORY_LIMIT && signatures.ok.every((s) => found.has(s)),
    };
  }

  /** SOL's dollar price near a moment, from CoinGecko's history. */
  async function solPrices(movements: Movement[]) {
    const oldest = movements[0]?.time;
    if (oldest === undefined) return () => null;
    // Up to 90 days CoinGecko gives hourly points; a year is the most the free plans allow.
    const days = now() / 1000 - oldest < 89 * 86_400 ? '90' : '365';
    const points = await remember(`wallet:sol:${days}`, WALLET_TTL_SECONDS.solHistory, async () => {
      const response = await client.get<{ prices: [number, number][] }>(
        '/coins/solana/market_chart',
        { vs_currency: 'usd', days },
      );
      return response.prices;
    });
    return (time: number): number | null => {
      let best: [number, number] | undefined;
      for (const point of points) {
        if (!best || Math.abs(point[0] / 1000 - time) < Math.abs(best[0] / 1000 - time)) {
          best = point;
        }
      }
      // Nothing within two days means the history does not reach back that far.
      return best && Math.abs(best[0] / 1000 - time) < 2 * 86_400 ? best[1] : null;
    };
  }

  /** Symbols and names: the coin list first, then CoinGecko's onchain data with a key. */
  async function names(mints: string[]): Promise<Map<string, Name>> {
    const list = await coinList.get();
    const found = new Map<string, Name>();
    const unknown: string[] = [];
    for (const mint of new Set(mints)) {
      const listed = list.byMint.get(mint);
      if (mint === SOL_MINT) found.set(mint, { symbol: 'SOL', name: 'Solana' });
      else if (listed) {
        found.set(mint, { symbol: listed.symbol.toUpperCase(), name: listed.name });
      } else {
        const known = await cache.get<Name>(`wallet:name:${mint}`);
        if (known) found.set(mint, known);
        else unknown.push(mint);
      }
    }

    const wanted = onchain ? unknown.slice(0, LOOKUP_LIMIT) : [];
    for (let at = 0; at < wanted.length; at += 30) {
      try {
        const { data } = await client.get<{
          data: { attributes: { address: string; symbol: string | null; name: string | null } }[];
        }>(`/onchain/networks/solana/tokens/multi/${wanted.slice(at, at + 30).join(',')}`, {});
        for (const { attributes } of data) {
          const name = { symbol: attributes.symbol, name: attributes.name };
          found.set(attributes.address, name);
          await cache.set(`wallet:name:${attributes.address}`, name, WALLET_TTL_SECONDS.names);
        }
      } catch (error) {
        // A missing name is no reason to hide the balance.
        if (!(error instanceof CoinGeckoError)) throw error;
        break;
      }
    }
    return found;
  }

  /** Listed tokens first, then as many unlisted ones as the lookup limit allows. */
  async function quotes(mints: string[]) {
    const list = await coinList.get();
    const listed = mints.filter((mint) => mint === SOL_MINT || list.byMint.has(mint));
    const unlisted = mints.filter((mint) => !listed.includes(mint)).slice(0, LOOKUP_LIMIT);
    return prices.get({ mints: [...listed, ...unlisted] }, 'USD');
  }

  /** CoinGecko's answer when the plan includes it, otherwise null. */
  async function fromApi<T>(key: string, load: (walletApi: WalletApi) => Promise<T>) {
    if (!api) return null;
    try {
      return await remember(key, WALLET_TTL_SECONDS.api, () => load(api));
    } catch (error) {
      if (error instanceof CoinGeckoError) return null;
      throw error;
    }
  }

  async function chainPnl(wallet: string, held: Record<string, number>): Promise<WalletPnl | null> {
    try {
      const { movements, complete } = await history(wallet);
      const solPriceAt = await solPrices(movements);
      const priced = movements.map((movement) => priceMovement(movement, solPriceAt));
      // Positions since sold out still need no price: they have nothing left to value.
      const moved = [...new Set(movements.flatMap((m) => m.changes.map((c) => c.mint)))];
      const open = await quotes(moved.filter((mint) => held[mint]));
      const rows = profitAndLoss(
        priced,
        held,
        Object.fromEntries(Object.entries(open).map(([mint, quote]) => [mint, quote.price])),
      );
      const known = await names(rows.map((row) => row.mint));
      const tokens = rows
        .map((row) => ({ ...row, symbol: known.get(row.mint)?.symbol ?? null }))
        .sort((a, b) => b.realizedUsd + b.unrealizedUsd - (a.realizedUsd + a.unrealizedUsd));
      return {
        source: 'chain',
        realizedUsd: tokens.reduce((sum, t) => sum + t.realizedUsd, 0),
        unrealizedUsd: tokens.reduce((sum, t) => sum + t.unrealizedUsd, 0),
        tokens,
        complete,
      };
    } catch (error) {
      if (error instanceof RpcError || error instanceof CoinGeckoError) return null;
      throw error;
    }
  }

  return {
    /** Holdings with their value, and profit and loss unless `withPnl` is off. */
    async portfolio(wallet: string, { withPnl = true } = {}) {
      const held = await balances(wallet);
      const mints = Object.keys(held);
      const [priced, known] = await Promise.all([quotes(mints), names(mints)]);
      const holdings: Holding[] = mints
        .map((mint) => {
          const amount = held[mint]!;
          const quote = priced[mint];
          return {
            mint,
            symbol: known.get(mint)?.symbol ?? null,
            name: known.get(mint)?.name ?? null,
            amount,
            priceUsd: quote?.price ?? null,
            valueUsd: quote ? amount * quote.price : null,
            change24h: quote?.change24h ?? null,
          };
        })
        .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

      let pnl: WalletPnl | null = null;
      if (withPnl) {
        const official = await fromApi(`wallet:pnl:${wallet}`, (walletApi) =>
          walletApi.pnl(wallet),
        );
        pnl = official
          ? { source: 'coingecko', complete: true, ...official }
          : await chainPnl(wallet, held);
      }

      return {
        totalValueUsd: holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0),
        holdings,
        pnl,
      };
    },

    /** Recent trades, newest first. */
    async trades(
      wallet: string,
    ): Promise<{ source: WalletSource; trades: WalletTrade[]; complete: boolean }> {
      let source: WalletSource = 'coingecko';
      let found = await fromApi(`wallet:trades:${wallet}`, (walletApi) => walletApi.trades(wallet));
      if (!found) {
        source = 'chain';
        const { movements, complete } = await history(wallet);
        const solPriceAt = await solPrices(movements);
        const trades = movements.toReversed().flatMap((movement) => {
          const { swap } = priceMovement(movement, solPriceAt);
          if (!swap) return [];
          return {
            signature: movement.signature,
            time: new Date(movement.time * 1000).toISOString(),
            from: { ...swap.from, symbol: null },
            to: { ...swap.to, symbol: null },
            valueUsd: swap.valueUsd,
          };
        });
        found = { trades, complete };
      }

      const known = await names(found.trades.flatMap((t) => [t.from.mint, t.to.mint]));
      const named = (side: WalletTrade['from']) => ({
        ...side,
        symbol: known.get(side.mint)?.symbol ?? null,
      });
      return {
        source,
        complete: found.complete,
        trades: found.trades.map((t) => ({ ...t, from: named(t.from), to: named(t.to) })),
      };
    },
  };
}

export type WalletService = ReturnType<typeof createWalletService>;
