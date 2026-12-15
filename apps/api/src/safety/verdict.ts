import {
  PRICE_ATTRIBUTION,
  SAFETY_DISCLAIMER,
  type SafetyResponse,
  SOL_MINT,
  USDC_MINT,
} from '@wandapay/shared';

import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import { assess } from './assess';
import { moneyWriter } from './money';
import { describeSwap, type SafetyService } from './service';

/** The size the safety test uses, the same as on the token page, so its answer is shared. */
const SAFETY_USD = 100;

/**
 * The safety verdict a swap or payment shows before signing. Null for SOL and USDC, which need
 * none, and when the token can't be checked right now: callers then warn instead of assuming.
 */
export function createVerdict(safety: SafetyService, prices: LocalPrices) {
  return async function verdict(mint: string, currency: string): Promise<SafetyResponse | null> {
    if (mint === SOL_MINT || mint === USDC_MINT) return null;
    try {
      const facts = await safety.facts(mint, SAFETY_USD);
      const rate = await prices.usdRate(currency);
      return {
        mint,
        ...assess(facts, moneyWriter(rate)),
        swap: describeSwap(facts.swap, SAFETY_USD),
        disclaimer: SAFETY_DISCLAIMER,
        attribution: PRICE_ATTRIBUTION,
      };
    } catch (error) {
      if (error instanceof UnsupportedCurrencyError) throw error;
      return null;
    }
  };
}

export type Verdict = ReturnType<typeof createVerdict>;
