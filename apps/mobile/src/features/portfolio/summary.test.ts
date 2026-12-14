import { type Holding, SOL_MINT, type WalletResponse, type WalletTrade } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { formatAmount, summarize, tokenLabel, tradesToday } from './summary';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const holding = (mint: string, valueUsd: number | null, change24h: number | null): Holding => ({
  mint,
  symbol: null,
  name: null,
  amount: 1,
  priceUsd: valueUsd,
  valueUsd,
  change24h,
});

const wallet = (holdings: Holding[]): WalletResponse => ({
  currency: 'NGN',
  rate: 1500,
  approximate: false,
  address: 'wallet',
  totalValueUsd: holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0),
  holdings,
  pnl: {
    source: 'chain',
    realizedUsd: 5,
    unrealizedUsd: 10,
    complete: true,
    tokens: [
      {
        mint: BONK,
        symbol: 'BONK',
        realizedUsd: 5,
        unrealizedUsd: 10,
        boughtUsd: 100,
        soldUsd: 30,
        buys: 2,
        sells: 1,
        partial: false,
      },
    ],
  },
  attribution: 'Data by CoinGecko API',
});

describe('summarize', () => {
  it('measures the day change against what the same holdings were worth a day ago', () => {
    // 110 was 100 yesterday, and 90 was 100: the two cancel out.
    const found = summarize(wallet([holding(SOL_MINT, 110, 10), holding(BONK, 90, -10)]));
    expect(found.totalUsd).toBe(200);
    expect(found.dayChange?.usd).toBeCloseTo(0);
    expect(found.rows.map((row) => row.dayChangeUsd)).toEqual([
      expect.closeTo(10),
      expect.closeTo(-10),
    ]);
  });

  it('leaves holdings without a change out of the percentage', () => {
    const found = summarize(wallet([holding(SOL_MINT, 150, 50), holding(BONK, 1000, null)]));
    expect(found.dayChange).toEqual({ usd: 50, percent: 50 });
  });

  it('has no day change for an empty or unpriced wallet', () => {
    expect(summarize(wallet([])).dayChange).toBeNull();
    expect(summarize(wallet([holding(BONK, null, null)])).dayChange).toBeNull();
  });

  it('sets aside dust and unpriced tokens, and attaches profit by token', () => {
    const found = summarize(
      wallet([holding(BONK, 20, 1), holding(SOL_MINT, 0.001, 1), holding('other111', null, null)]),
    );
    expect(found.rows.map((row) => row.mint)).toEqual([BONK]);
    expect(found.minor).toHaveLength(2);
    expect(found.rows[0]!.profitUsd).toBe(15);
    expect(found.minor[0]!.profitUsd).toBeNull();
  });

  it('skips movers whose change would read as zero', () => {
    const found = summarize(wallet([holding('a', 1000, 0.01), holding('b', 0.5, 2)]));
    expect(found.movers.map((row) => row.mint)).toEqual(['b']);
  });

  it('lists the three biggest movers by money, up or down', () => {
    const found = summarize(
      wallet([
        holding('a', 1000, 1),
        holding('b', 100, -50),
        holding('c', 50, 100),
        holding('d', 10, 1),
      ]),
    );
    expect(found.movers.map((row) => row.mint)).toEqual(['b', 'c', 'a']);
  });
});

describe('labels and amounts', () => {
  it('names a token by symbol, or by its address', () => {
    expect(tokenLabel(SOL_MINT, null)).toBe('SOL');
    expect(tokenLabel(BONK, 'Bonk')).toBe('Bonk');
    expect(tokenLabel(BONK, null)).toBe('DezX…B263');
  });

  it('writes amounts of any size', () => {
    expect(formatAmount(12_400_000)).toBe('12.4M');
    expect(formatAmount(1234.567)).toBe('1,234.57');
    expect(formatAmount(0.000012345678)).toBe('0.00001235');
  });

  it('keeps only the last 24 hours of trades', () => {
    const now = Date.parse('2026-12-14T12:00:00Z');
    const at = (time: string) => ({ time }) as WalletTrade;
    const trades = [at('2026-12-14T11:00:00Z'), at('2026-12-13T11:00:00Z')];
    expect(tradesToday(trades, now)).toEqual([trades[0]]);
  });
});
