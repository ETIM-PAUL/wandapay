import type { CurrencyRate } from './market';

/** All money here is in US dollars; responses carry the rate to the user's currency. */

export const WHATIF_MODES = ['hold', 'weekly'] as const;
export type WhatIfMode = (typeof WHATIF_MODES)[number];
export const WHATIF_DAYS = [90, 180, 365] as const;
export type WhatIfDays = (typeof WHATIF_DAYS)[number];

/** [time in ms, price in USD], oldest first. */
export type PricePoint = [number, number];

export interface WhatIfResult {
  mode: WhatIfMode;
  /** How much was put in over the whole period. */
  investedUsd: number;
  /** What it would be worth at the latest price. */
  valueUsd: number;
  gainUsd: number;
  /** Null when nothing was invested. */
  gainPercent: number | null;
  buys: number;
  from: string;
  to: string;
}

export interface WhatIfResponse extends CurrencyRate {
  mint: string;
  symbol: string;
  days: WhatIfDays;
  result: WhatIfResult;
  attribution: string;
}

const DAY = 86_400_000;

/** One dollar amount held from the start: "if you had bought then and held". */
export function whatIfHold(points: PricePoint[], amountUsd: number): WhatIfResult | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || first[1] <= 0 || last[1] <= 0 || !(amountUsd > 0)) return null;
  const valueUsd = (amountUsd / first[1]) * last[1];
  return result('hold', amountUsd, valueUsd, 1, first[0], last[0]);
}

/**
 * A fixed amount bought once a week, on the first price each week from the start, and held.
 * The latest price values everything.
 */
export function whatIfWeekly(points: PricePoint[], weeklyUsd: number): WhatIfResult | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || last[1] <= 0 || !(weeklyUsd > 0)) return null;
  let tokens = 0;
  let buys = 0;
  let next = first[0];
  for (const [time, price] of points) {
    if (time < next || price <= 0) continue;
    tokens += weeklyUsd / price;
    buys += 1;
    next = time + 7 * DAY;
  }
  if (buys === 0) return null;
  return result('weekly', weeklyUsd * buys, tokens * last[1], buys, first[0], last[0]);
}

function result(
  mode: WhatIfMode,
  investedUsd: number,
  valueUsd: number,
  buys: number,
  from: number,
  to: number,
): WhatIfResult {
  return {
    mode,
    investedUsd,
    valueUsd,
    gainUsd: valueUsd - investedUsd,
    gainPercent: investedUsd > 0 ? ((valueUsd - investedUsd) / investedUsd) * 100 : null,
    buys,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
  };
}
