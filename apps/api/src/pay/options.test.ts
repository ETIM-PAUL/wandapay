import type { Holding } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { rankOptions } from './options';

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

const holding = (
  mint: string,
  valueUsd: number,
  change24h: number | null,
  priceUsd = 1,
): Holding => ({
  mint,
  symbol: mint.slice(0, 3),
  name: null,
  amount: valueUsd / priceUsd,
  priceUsd,
  valueUsd,
  change24h,
});

describe('payment options', () => {
  const liquid = () => 5_000_000;

  it('puts the biggest gainer first and USDC last', () => {
    const options = rankOptions(
      [holding(USDC, 100, 0), holding(SOL, 50, 1.2, 150), holding(BONK, 40, 9.5, 0.00002)],
      10,
      liquid,
    );
    expect(options.map((option) => option.mint)).toEqual([BONK, SOL, USDC]);
    expect(options[0]!.reason).toContain('9.5%');
    expect(options.at(-1)!.amount).toBe('10');
  });

  it('leaves out tokens the wallet cannot cover', () => {
    const options = rankOptions([holding(BONK, 5, 9), holding(SOL, 10.2, 1)], 10, liquid);
    expect(options.map((option) => option.mint)).toEqual([]);
  });

  it('leaves out thin or unknown liquidity, but never SOL', () => {
    const thin = (mint: string) => (mint === JUP ? 1_000 : null);
    const options = rankOptions(
      [holding(JUP, 100, 5), holding(BONK, 100, 4), holding(SOL, 100, 0, 150)],
      10,
      thin,
    );
    expect(options.map((option) => option.mint)).toEqual([SOL]);
  });

  it('wants pools far bigger than the payment', () => {
    const options = rankOptions([holding(JUP, 50_000, 5)], 20_000, () => 1_000_000);
    expect(options).toEqual([]);
  });

  it('rounds the amount up so it covers the price', () => {
    const [option] = rankOptions([holding(SOL, 100, 0, 3)], 10, liquid);
    expect(option!.amount).toBe('3.333334');
  });
});
