import { describe, expect, it } from 'vitest';

import { computeRewind, findMoments, realizedBySell } from './rewind';
import type { WalletTrade } from './wallet';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const NOW = Date.parse('2026-12-13T18:00:00Z');
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

function trade(
  signature: string,
  time: string,
  from: [string, number, string | null],
  to: [string, number, string | null],
  valueUsd: number | null,
): WalletTrade {
  return {
    signature,
    time,
    from: { mint: from[0], amount: from[1], symbol: from[2] },
    to: { mint: to[0], amount: to[1], symbol: to[2] },
    valueUsd,
  };
}

// Buy 1000 BONK for $10 ten days ago, buy 1000 more for $30 three days ago, sell 1000 for $40.
const trades = [
  trade('buy1', daysAgo(10), [USDC, 10, 'USDC'], [BONK, 1000, 'BONK'], 10),
  trade('buy2', daysAgo(3), [USDC, 30, 'USDC'], [BONK, 1000, 'BONK'], 30),
  trade('sell', daysAgo(1), [BONK, 1000, 'BONK'], [USDC, 40, 'USDC'], 40),
];

describe('realized profit', () => {
  it('uses the average cost of everything bought so far', () => {
    // Average cost is $20 per 1000, so selling 1000 for $40 earns $20.
    expect(realizedBySell(trades).get('sell')).toEqual({ usd: 20, cost: 20 });
    expect(realizedBySell(trades).has('buy1')).toBe(false);
  });
});

describe('weekly rewind', () => {
  const week = computeRewind({ trades, period: 'week', now: NOW, complete: true });

  it('counts only the last seven days', () => {
    expect(week.trades).toBe(2);
    expect(week.volumeUsd).toBe(70);
    expect(week.realizedUsd).toBe(20);
  });

  it('finds the best move and the favourite token', () => {
    expect(week.best).toEqual({ kind: 'sold', mint: BONK, symbol: 'BONK', usd: 20, percent: 100 });
    expect(week.topToken).toMatchObject({ mint: BONK, trades: 2 });
    expect(week.tokens).toBe(1);
  });

  it('falls back to the best open gain when nothing was sold at a profit', () => {
    const buys = trades.slice(0, 2);
    const stats = computeRewind({
      trades: buys,
      period: 'week',
      now: NOW,
      complete: true,
      pnl: [{ mint: BONK, symbol: 'BONK', unrealizedUsd: 12, boughtUsd: 30 }],
    });
    expect(stats.best).toEqual({
      kind: 'holding',
      mint: BONK,
      symbol: 'BONK',
      usd: 12,
      percent: 40,
    });
    expect(stats.unrealizedUsd).toBe(12);
  });

  it('covers the whole year for Crypto Wrapped', () => {
    const all = computeRewind({ trades, period: 'year', now: NOW, complete: true });
    expect(all.trades).toBe(3);
    expect(all.from.startsWith('2026-01-01') || all.from.startsWith('2025-12-31')).toBe(true);
  });

  it('is empty for a wallet that did not trade', () => {
    const quiet = computeRewind({ trades: [], period: 'week', now: NOW, complete: true });
    expect(quiet).toMatchObject({ trades: 0, realizedUsd: 0, best: null, topToken: null });
  });
});

describe('moments', () => {
  const base = { trades: [], now: NOW };

  it('spots an all-time high', () => {
    const moments = findMoments({
      ...base,
      holdings: [{ mint: JUP, symbol: 'JUP', priceUsd: 2.01, valueUsd: 100, athUsd: 2 }],
      pnl: [],
    });
    expect(moments.map((moment) => moment.kind)).toEqual(['ath']);
    expect(moments[0]!.title).toBe('JUP hit an all-time high');
  });

  it('spots a token up 50% on what it cost, but not 49%', () => {
    const holdings = [{ mint: JUP, symbol: 'JUP', priceUsd: 1, valueUsd: 150, athUsd: 9 }];
    expect(
      findMoments({ ...base, holdings, pnl: [{ mint: JUP, unrealizedUsd: 50 }] }),
    ).toHaveLength(1);
    expect(
      findMoments({ ...base, holdings, pnl: [{ mint: JUP, unrealizedUsd: 49 }] }),
    ).toHaveLength(0);
  });

  it('spots a one-year anniversary of the first purchase', () => {
    const old = [trade('first', daysAgo(365.5), [USDC, 5, 'USDC'], [BONK, 100, 'BONK'], 5)];
    const moments = findMoments({ holdings: [], pnl: [], trades: old, now: NOW });
    expect(moments).toEqual([
      expect.objectContaining({ kind: 'anniversary', title: 'One year of BONK' }),
    ]);
    const other = [trade('first', daysAgo(200), [USDC, 5, 'USDC'], [BONK, 100, 'BONK'], 5)];
    expect(findMoments({ holdings: [], pnl: [], trades: other, now: NOW })).toEqual([]);
  });
});
