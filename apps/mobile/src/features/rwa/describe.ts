import { formatChange } from '../prices/format';

/** Below this, a token's price can be far from what it is meant to track. */
export const THIN_LIQUIDITY_USD = 10_000;

/** "2.1% above average", "0.4% below average" or "In line with average". */
export function describePremium(percent: number): string {
  if (Math.abs(percent) < 0.05) return 'In line with average';
  const size = formatChange(Math.abs(percent)).slice(1);
  return `${size} ${percent > 0 ? 'above' : 'below'} average`;
}
