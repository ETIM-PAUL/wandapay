export type SafetyVerdict = 'safe' | 'caution' | 'risky';

/** `risk` makes a token risky, `warning` makes it caution; `good` and `info` change nothing. */
export interface SafetyReason {
  level: 'risk' | 'warning' | 'good' | 'info';
  text: string;
}

/** Would buying this much and selling it straight back lose a lot? */
export interface SwapCheck {
  /** Size tested, in US dollars. */
  usd: number;
  /** Percent lost on the round trip; null when it could not be measured. */
  lossPercent: number | null;
  /** False when the loss is too big or there is no way to sell. Null when unknown. */
  ok: boolean | null;
}

/** Required wherever a verdict is shown. */
export const SAFETY_DISCLAIMER = 'A guide, not financial advice.';

export interface SafetyResponse {
  mint: string;
  verdict: SafetyVerdict;
  /** Worst first, at most five. */
  reasons: SafetyReason[];
  swap: SwapCheck;
  disclaimer: typeof SAFETY_DISCLAIMER;
  attribution: string;
}
