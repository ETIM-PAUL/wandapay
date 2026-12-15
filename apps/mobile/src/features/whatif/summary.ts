import type { WhatIfResponse } from '../../../../../packages/shared/src/whatif';
import { formatMoney } from '../prices/format';

/** One plain sentence for a What If result, in the user's currency. */
export function describeWhatIf(data: WhatIfResponse, currency: string): string {
  const { result, rate, symbol, days } = data;
  const money = (usd: number) => formatMoney(usd * rate, currency);
  const lead =
    result.mode === 'hold'
      ? `If you had put in ${money(result.investedUsd)} ${days} days ago and held`
      : `If you had bought ${money(result.investedUsd / result.buys)} of ${symbol} every week for ${days} days (${money(result.investedUsd)} in all)`;
  const percent = result.gainPercent === null ? '' : ` (${Math.round(result.gainPercent)}%)`;
  const verb = result.gainUsd >= 0 ? 'up' : 'down';
  return `${lead}, it would be worth ${money(result.valueUsd)} now: ${verb} ${money(Math.abs(result.gainUsd))}${percent}. Past prices do not predict future ones.`;
}
