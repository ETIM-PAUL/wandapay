/** A dollar amount written in the user's currency, short: "₦41M", "≈GHS 4.2K". */
export function moneyWriter({
  currency,
  rate,
  approximate,
}: {
  currency: string;
  rate: number;
  approximate: boolean;
}) {
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  return (usd: number) => {
    const amount = usd * rate;
    // Cents mean nothing in a figure like this.
    const rounded = amount >= 10 ? Math.round(amount) : amount;
    return `${approximate ? '≈' : ''}${format.format(rounded)}`;
  };
}
