import { type Holding, SOL_MINT, type WalletResponse } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { toSnapshot, toView } from './widget-data';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const holding = (mint: string, symbol: string, valueUsd: number, change24h: number): Holding => ({
  mint,
  symbol,
  name: symbol,
  amount: 1,
  priceUsd: valueUsd,
  valueUsd,
  change24h,
});

const wallet: WalletResponse = {
  currency: 'NGN',
  rate: 1000,
  approximate: false,
  address: 'wallet',
  totalValueUsd: 18,
  holdings: [
    holding(BONK, 'BONK', 10, 25),
    holding(SOL_MINT, 'SOL', 5, -2),
    holding(USDC, 'USDC', 3, 0),
  ],
  pnl: null,
  attribution: 'Data by CoinGecko API',
};

const at = new Date(2026, 11, 14, 14, 5).getTime();

describe('widget data', () => {
  it('counts SOL and dollar coins as spendable, in the user’s currency', () => {
    expect(toSnapshot(wallet, at)).toMatchObject({
      spendable: 8000,
      total: 18_000,
      mover: { label: 'BONK', change24h: 25 },
    });
  });

  it('shows amounts, the top mover and when it was read', () => {
    expect(toView(toSnapshot(wallet, at), false, at)).toEqual({
      spendable: '₦8,000',
      total: '₦18,000',
      mover: { text: 'BONK +25.0%', up: true },
      updated: '14:05',
    });
  });

  it('hides every amount but not the percentage', () => {
    const view = toView(toSnapshot(wallet, at), true, at);
    expect(view.spendable).toBe('••••••');
    expect(view.total).toBe('••••••');
    expect(view.mover?.text).toBe('BONK +25.0%');
  });

  it('dates data from an earlier day', () => {
    const view = toView(toSnapshot(wallet, at), false, at + 24 * 60 * 60 * 1000);
    expect(view.updated).toBe('14 Dec 14:05');
  });
});
