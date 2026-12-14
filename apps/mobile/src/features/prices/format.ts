import { currencyOption } from '../currency/currencies';

/** "₦78,770", "$57.58", "KSh0.00001234". Big amounts drop the decimals. */
export function formatMoney(amount: number, currency: string): string {
  const size = Math.abs(amount);
  const options: Intl.NumberFormatOptions =
    size >= 1000
      ? { maximumFractionDigits: 0 }
      : size >= 1 || size === 0
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : { maximumSignificantDigits: 4 };
  const sign = amount < 0 ? '-' : '';
  return `${sign}${currencyOption(currency).symbol}${size.toLocaleString('en-US', options)}`;
}

/** A price in the user's currency, with "≈" when it came through a separate exchange rate. */
export function formatPrice(
  { price, approximate }: { price: number; approximate: boolean },
  currency: string,
): string {
  return `${approximate ? '≈' : ''}${formatMoney(price, currency)}`;
}

/** "₦1.2B", "$350K": for big totals such as liquidity and volume. */
export function formatCompact(amount: number, currency: string): string {
  const units: [number, string][] = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  // 999,950 rounds to "1M", not "1000K".
  const unit = units.find(([size]) => Math.abs(amount) >= size * 0.99995);
  if (!unit) return formatMoney(amount, currency);
  const [size, letter] = unit;
  const short = Number((Math.abs(amount) / size).toFixed(1));
  return `${amount < 0 ? '-' : ''}${currencyOption(currency).symbol}${short}${letter}`;
}

/** "+1.1%" or "-3.0%". */
export function formatChange(percent: number): string {
  return `${percent >= 0 ? '+' : ''}${percent.toFixed(1)}%`;
}
