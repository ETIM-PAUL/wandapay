/**
 * How many people a CoinGecko plan can serve. Shared caches mean calls grow slower than users,
 * so this uses the measured calls per active user per day as a safe (high) estimate.
 */
export const PLAN_CALLS_PER_MONTH = {
  /** Public figures for CoinGecko's Demo and Analyst plans, as last checked. */
  demo: 10_000,
  analyst: 500_000,
} as const;

export const HEADROOM = 2;

export function dailyActiveCapacity(input: {
  monthlyCalls: number;
  callsPerActiveUserDay: number;
  /** Spare room to keep: 2 means use at most half the plan. */
  headroom?: number;
}): number {
  const { monthlyCalls, callsPerActiveUserDay, headroom = HEADROOM } = input;
  if (!(callsPerActiveUserDay > 0)) return Infinity;
  return Math.floor(monthlyCalls / 30 / headroom / callsPerActiveUserDay);
}
