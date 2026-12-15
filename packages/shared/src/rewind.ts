import type { Badge } from './badges';
import type { CurrencyRate } from './market';
import { STABLECOINS, type TokenPnl, type WalletTrade } from './wallet';

/** All money in this file is in US dollars; responses carry the rate to the user's currency. */

export const REWIND_PERIODS = ['week', 'year'] as const;
export type RewindPeriod = (typeof REWIND_PERIODS)[number];

export interface BestMove {
  /** "sold" is a profit taken; "holding" is a gain not yet sold. */
  kind: 'sold' | 'holding';
  mint: string;
  symbol: string | null;
  usd: number;
  /** Gain as a percent of what it cost. */
  percent: number | null;
}

export interface RewindStats {
  period: RewindPeriod;
  /** ISO times the recap covers. */
  from: string;
  to: string;
  trades: number;
  volumeUsd: number;
  /** Profit or loss locked in by sells during the period, at average cost. */
  realizedUsd: number;
  /** Profit or loss still open across everything held now. */
  unrealizedUsd: number | null;
  topToken: { mint: string; symbol: string | null; trades: number } | null;
  best: BestMove | null;
  /** How many different tokens were traded. */
  tokens: number;
  /** False when older trades are not loaded yet, so the figures may grow. */
  complete: boolean;
}

export const MOMENT_KINDS = ['ath', 'up50', 'anniversary'] as const;
export type MomentKind = (typeof MOMENT_KINDS)[number];

export interface Moment {
  kind: MomentKind;
  mint: string;
  symbol: string | null;
  title: string;
  body: string;
  /** Stable for the same moment, so it is only pushed once. */
  key: string;
}

export interface RewindResponse extends CurrencyRate {
  address: string;
  stats: RewindStats;
  moments: Moment[];
  badges: Badge[];
  attribution: string;
}

const isCash = (mint: string) => STABLECOINS.has(mint);
const label = (symbol: string | null, mint: string) => symbol ?? `${mint.slice(0, 4)}…`;

/** Start of the recap window: the last 7 days, or the calendar year so far. */
export function periodStart(period: RewindPeriod, now: number): number {
  if (period === 'week') return now - 7 * 24 * 60 * 60 * 1000;
  return new Date(new Date(now).getFullYear(), 0, 1).getTime();
}

interface Held {
  amount: number;
  cost: number;
}

/**
 * Realized profit on each sell, at average cost, going through every trade oldest first. Buys and
 * trades without a value return 0. Keyed by transaction signature.
 */
export function realizedBySell(trades: WalletTrade[]): Map<string, { usd: number; cost: number }> {
  const held = new Map<string, Held>();
  const result = new Map<string, { usd: number; cost: number }>();
  const position = (mint: string) => {
    let found = held.get(mint);
    if (!found) held.set(mint, (found = { amount: 0, cost: 0 }));
    return found;
  };

  const oldestFirst = [...trades].sort((a, b) => a.time.localeCompare(b.time));
  for (const trade of oldestFirst) {
    const { from, to, valueUsd } = trade;
    if (valueUsd === null) {
      // No price: the tokens still left, so later sells use the right cost.
      if (!isCash(from.mint)) {
        const sold = position(from.mint);
        const matched = Math.min(from.amount, sold.amount);
        const cost = sold.amount > 0 ? (sold.cost / sold.amount) * matched : 0;
        sold.amount -= matched;
        sold.cost -= cost;
      }
      continue;
    }
    if (!isCash(from.mint)) {
      const sold = position(from.mint);
      const matched = Math.min(from.amount, sold.amount);
      const cost = sold.amount > 0 ? (sold.cost / sold.amount) * matched : 0;
      sold.amount -= matched;
      sold.cost -= cost;
      // Only the part of the sale with a known cost counts as profit or loss.
      const proceeds = from.amount > 0 ? valueUsd * (matched / from.amount) : 0;
      if (matched > 0) result.set(trade.signature, { usd: proceeds - cost, cost });
    }
    if (!isCash(to.mint)) {
      const bought = position(to.mint);
      bought.amount += to.amount;
      bought.cost += valueUsd;
    }
  }
  return result;
}

/**
 * The recap for a window. `pnl` adds what is still open; without it only locked-in figures show.
 */
export function computeRewind(input: {
  trades: WalletTrade[];
  period: RewindPeriod;
  now: number;
  complete: boolean;
  pnl?: Pick<TokenPnl, 'mint' | 'symbol' | 'unrealizedUsd' | 'boughtUsd'>[] | null;
}): RewindStats {
  const { trades, period, now, complete, pnl } = input;
  const start = periodStart(period, now);
  const inWindow = trades.filter((trade) => {
    const time = Date.parse(trade.time);
    return time >= start && time <= now;
  });

  const realized = realizedBySell(trades);
  const sells = inWindow.flatMap((trade) => {
    const profit = realized.get(trade.signature);
    return profit ? [{ trade, ...profit }] : [];
  });
  const realizedUsd = sells.reduce((sum, sell) => sum + sell.usd, 0);

  const counts = new Map<string, { symbol: string | null; trades: number }>();
  for (const { from, to } of inWindow) {
    for (const side of [from, to]) {
      if (isCash(side.mint)) continue;
      const entry = counts.get(side.mint) ?? { symbol: side.symbol, trades: 0 };
      entry.trades += 1;
      counts.set(side.mint, entry);
    }
  }
  const top = [...counts].sort((a, b) => b[1].trades - a[1].trades)[0];

  // The best sale, or failing that the best open gain on something bought in the window.
  let best: BestMove | null = null;
  const bestSell = [...sells].sort((a, b) => b.usd - a.usd)[0];
  if (bestSell && bestSell.usd > 0) {
    best = {
      kind: 'sold',
      mint: bestSell.trade.from.mint,
      symbol: bestSell.trade.from.symbol,
      usd: bestSell.usd,
      percent: bestSell.cost > 0 ? (bestSell.usd / bestSell.cost) * 100 : null,
    };
  } else if (pnl) {
    const boughtIn = new Set(inWindow.map((trade) => trade.to.mint));
    const open = pnl
      .filter((token) => boughtIn.has(token.mint) && token.unrealizedUsd > 0)
      .sort((a, b) => b.unrealizedUsd - a.unrealizedUsd)[0];
    if (open) {
      best = {
        kind: 'holding',
        mint: open.mint,
        symbol: open.symbol,
        usd: open.unrealizedUsd,
        percent: open.boughtUsd > 0 ? (open.unrealizedUsd / open.boughtUsd) * 100 : null,
      };
    }
  }

  return {
    period,
    from: new Date(start).toISOString(),
    to: new Date(now).toISOString(),
    trades: inWindow.length,
    volumeUsd: inWindow.reduce((sum, trade) => sum + (trade.valueUsd ?? 0), 0),
    realizedUsd,
    unrealizedUsd: pnl ? pnl.reduce((sum, token) => sum + token.unrealizedUsd, 0) : null,
    topToken: top ? { mint: top[0], symbol: top[1].symbol, trades: top[1].trades } : null,
    best,
    tokens: counts.size,
    complete,
  };
}

const DAY = 24 * 60 * 60 * 1000;

export interface HoldingFacts {
  mint: string;
  symbol: string | null;
  priceUsd: number | null;
  valueUsd: number | null;
  /** The token's highest price ever, when known. */
  athUsd?: number | null;
}

/**
 * Moments worth a notification: a token at an all-time high, one up 50% on what it cost, and a
 * year since the first time the wallet bought a token.
 */
export function findMoments(input: {
  holdings: HoldingFacts[];
  pnl: Pick<TokenPnl, 'mint' | 'unrealizedUsd'>[];
  trades: WalletTrade[];
  now: number;
}): Moment[] {
  const { holdings, pnl, trades, now } = input;
  const moments: Moment[] = [];
  const day = new Date(now).toISOString().slice(0, 10);

  for (const holding of holdings) {
    const name = label(holding.symbol, holding.mint).toUpperCase();
    // A price within half a percent of the record counts as the record.
    if (holding.priceUsd && holding.athUsd && holding.priceUsd >= holding.athUsd * 0.995) {
      moments.push({
        kind: 'ath',
        mint: holding.mint,
        symbol: holding.symbol,
        title: `${name} hit an all-time high`,
        body: `${name} is at its highest price ever.`,
        key: `ath:${holding.mint}:${holding.athUsd}`,
      });
    }
    const open = pnl.find((token) => token.mint === holding.mint)?.unrealizedUsd;
    if (
      open &&
      holding.valueUsd &&
      holding.valueUsd - open > 0 &&
      open / (holding.valueUsd - open) >= 0.5
    ) {
      moments.push({
        kind: 'up50',
        mint: holding.mint,
        symbol: holding.symbol,
        title: `${name} is up 50% since you bought`,
        body: `Your ${name} is worth over 1.5 times what it cost.`,
        key: `up50:${holding.mint}`,
      });
    }
  }

  // Anniversary: the first purchase of a token fell within a day of a year ago.
  const firstBought = new Map<string, WalletTrade>();
  for (const trade of [...trades].sort((a, b) => a.time.localeCompare(b.time))) {
    if (!isCash(trade.to.mint) && !firstBought.has(trade.to.mint)) {
      firstBought.set(trade.to.mint, trade);
    }
  }
  for (const [mint, trade] of firstBought) {
    const age = now - Date.parse(trade.time);
    if (age >= 365 * DAY && age < 366 * DAY) {
      const name = label(trade.to.symbol, mint).toUpperCase();
      moments.push({
        kind: 'anniversary',
        mint,
        symbol: trade.to.symbol,
        title: `One year of ${name}`,
        body: `You first bought ${name} a year ago today.`,
        key: `anniversary:${mint}:${day.slice(0, 4)}`,
      });
    }
  }
  return moments;
}
