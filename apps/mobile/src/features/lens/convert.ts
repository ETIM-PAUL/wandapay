/** How many coins a price buys at a coin's price in the same currency. Null when it can't be said. */
export function coinsFor(amount: number, coinPrice: number | undefined): number | null {
  return coinPrice && coinPrice > 0 && amount > 0 ? amount / coinPrice : null;
}

/** "0.21" for a small amount, "1,250" for a big one: enough digits to be useful, no more. */
export function formatCoins(coins: number): string {
  const size = Math.abs(coins);
  const options: Intl.NumberFormatOptions =
    size >= 1000
      ? { maximumFractionDigits: 0 }
      : size >= 1
        ? { maximumFractionDigits: 2 }
        : { maximumSignificantDigits: 2 };
  return coins.toLocaleString('en-US', options);
}
