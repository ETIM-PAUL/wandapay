import type { CurrencyRate } from './market';

/** A buy plan Wandapay reminds you about; you still approve and sign every purchase. */
export const RECURRING_EVERY_DAYS = [1, 7, 14, 30] as const;
export type RecurringEvery = (typeof RECURRING_EVERY_DAYS)[number];
export const MAX_PLANS_PER_DEVICE = 10;

export interface RecurringPlan {
  id: string;
  mint: string;
  symbol: string;
  /** What to spend each time, in US dollars worth, at the rate when the plan was made. */
  amountUsd: number;
  everyDays: RecurringEvery;
  /** The next reminder, as a UNIX time in ms. */
  nextAt: number;
  createdAt: number;
}

export interface CreatePlanRequest {
  deviceToken: string;
  mint: string;
  symbol: string;
  amountUsd: number;
  everyDays: RecurringEvery;
}

export interface PlansResponse extends CurrencyRate {
  plans: RecurringPlan[];
  pushConfigured: boolean;
}
