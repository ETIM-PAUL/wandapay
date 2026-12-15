import { type Holding, type PayOption, STABLECOINS, USDC_MINT } from '@wandapay/shared';

/** The least liquidity a token needs before it is offered for a payment, in dollars. */
export const MIN_LIQUIDITY_USD = 25_000;
/** A token's pool must be at least this many times the payment, so the swap barely moves it. */
export const LIQUIDITY_MULTIPLE = 100;
/** Held value must cover the payment by this much, for slippage and fees. */
const COVER = 1.03;

const SOL_MINT = 'So11111111111111111111111111111111111111112';

/**
 * Which of the payer's tokens could pay `usd`, best first. A token qualifies when the wallet
 * holds enough of it and its pools are deep enough; among those, the one up most today comes
 * first. USDC is always last, because it pays with no swap.
 */
export function rankOptions(
  holdings: Holding[],
  usd: number,
  liquidityOf: (mint: string) => number | null,
): PayOption[] {
  const options: PayOption[] = [];
  let usdc: PayOption | null = null;

  for (const holding of holdings) {
    const { mint, priceUsd, valueUsd } = holding;
    if (priceUsd === null || priceUsd <= 0 || valueUsd === null) continue;

    if (mint === USDC_MINT) {
      if (valueUsd >= usd) {
        usdc = {
          mint,
          symbol: 'USDC',
          amount: String(Math.ceil(usd * 1e6) / 1e6),
          usd,
          change24h: null,
          reason: 'Pays directly, with no swap',
        };
      }
      continue;
    }
    // Other dollar coins are swapped like any token but need no liquidity test.
    const stable = STABLECOINS.has(mint);
    if (valueUsd < usd * COVER) continue;
    if (!stable && mint !== SOL_MINT) {
      const liquidity = liquidityOf(mint);
      if (liquidity === null || liquidity < Math.max(MIN_LIQUIDITY_USD, usd * LIQUIDITY_MULTIPLE)) {
        continue;
      }
    }
    options.push({
      mint,
      symbol: holding.symbol,
      amount: String(Math.ceil((usd / priceUsd) * 1e6) / 1e6),
      usd,
      change24h: holding.change24h,
      reason:
        holding.change24h !== null && holding.change24h > 0
          ? `Up ${holding.change24h.toFixed(1)}% today, with deep enough liquidity`
          : 'Enough balance and deep enough liquidity',
    });
  }

  options.sort((a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity));
  return usdc ? [...options, usdc] : options;
}
