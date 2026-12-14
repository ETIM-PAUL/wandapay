import { SOL_MINT, type TokenPnl } from '@wandapay/shared';

import type { Movement } from './chain';

/** Dollar coins: a trade against one states its own value, and they are cash, not positions. */
export const STABLECOINS = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
]);

interface Side {
  mint: string;
  amount: number;
}

export interface PricedMovement extends Movement {
  /** Set when one thing went out and another came in. */
  swap?: { from: Side; to: Side; valueUsd: number | null };
}

/** Marks the swaps and puts a dollar value on them. */
export function priceMovement(
  movement: Movement,
  solPriceAt: (time: number) => number | null,
): PricedMovement {
  const out = movement.changes.filter((change) => change.amount < 0);
  const into = movement.changes.filter((change) => change.amount > 0);
  if (out.length !== 1 || into.length !== 1) return movement;

  const from = { mint: out[0]!.mint, amount: -out[0]!.amount };
  const to = into[0]!;
  const stable = [from, to].find((side) => STABLECOINS.has(side.mint));
  const sol = [from, to].find((side) => side.mint === SOL_MINT);
  const solPrice = sol ? solPriceAt(movement.time) : null;
  const valueUsd = stable ? stable.amount : sol && solPrice ? sol.amount * solPrice : null;
  return { ...movement, swap: { from, to, valueUsd } };
}

interface Position {
  /** Amount still held whose cost is known, and what it cost. */
  amount: number;
  cost: number;
  realized: number;
  bought: number;
  sold: number;
  buys: number;
  sells: number;
  partial: boolean;
}

/** Ignores the rounding left over from adding up decimal amounts. */
const more = (a: number, b: number) => a > b * (1 + 1e-6) + 1e-9;

/** Takes up to `amount` out of a position at average cost, and says how much it could. */
function take(position: Position, amount: number) {
  const matched = Math.min(amount, position.amount);
  const cost = matched > 0 ? (position.cost / position.amount) * matched : 0;
  position.amount -= matched;
  position.cost -= cost;
  if (more(amount, matched)) position.partial = true;
  return { matched, cost };
}

/**
 * Average-cost profit and loss. `movements` run oldest first. Only trades set a cost, so tokens
 * that arrived any other way are left out of the figures and mark their token as partial.
 */
export function profitAndLoss(
  movements: PricedMovement[],
  held: Record<string, number>,
  priceUsd: Record<string, number | null | undefined>,
): Omit<TokenPnl, 'symbol'>[] {
  const positions = new Map<string, Position>();
  const position = (mint: string) => {
    let found = positions.get(mint);
    if (!found) {
      found = {
        amount: 0,
        cost: 0,
        realized: 0,
        bought: 0,
        sold: 0,
        buys: 0,
        sells: 0,
        partial: false,
      };
      positions.set(mint, found);
    }
    return found;
  };

  for (const { swap, changes } of movements) {
    if (!swap || swap.valueUsd === null) {
      for (const { mint, amount } of changes) {
        if (amount < 0 && !STABLECOINS.has(mint)) take(position(mint), -amount);
      }
      continue;
    }
    const { from, to, valueUsd } = swap;
    if (!STABLECOINS.has(from.mint)) {
      const sold = position(from.mint);
      const { matched, cost } = take(sold, from.amount);
      const proceeds = valueUsd * (matched / from.amount);
      sold.realized += proceeds - cost;
      sold.sold += valueUsd;
      sold.sells += 1;
    }
    if (!STABLECOINS.has(to.mint)) {
      const bought = position(to.mint);
      bought.amount += to.amount;
      bought.cost += valueUsd;
      bought.bought += valueUsd;
      bought.buys += 1;
    }
  }

  return [...positions]
    .filter(([, p]) => p.buys + p.sells > 0)
    .map(([mint, p]) => {
      const holding = held[mint] ?? 0;
      const covered = Math.min(holding, p.amount);
      const price = priceUsd[mint];
      const unrealized =
        price != null && covered > 0 ? covered * price - (p.cost / p.amount) * covered : 0;
      return {
        mint,
        realizedUsd: p.realized,
        unrealizedUsd: unrealized,
        boughtUsd: p.bought,
        soldUsd: p.sold,
        buys: p.buys,
        sells: p.sells,
        partial: p.partial || more(holding, covered),
      };
    });
}
