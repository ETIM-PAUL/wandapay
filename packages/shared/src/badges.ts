import { STABLECOINS, type WalletTrade } from './wallet';

export const BADGE_IDS = [
  'diamond_hands',
  'dip_sniper',
  'stablecoin_saver',
  'quick_flipper',
  'explorer',
] as const;
export type BadgeId = (typeof BADGE_IDS)[number];

export interface Badge {
  id: BadgeId;
  name: string;
  /** Why it was earned, in plain words. */
  reason: string;
}

const DAY = 86_400_000;
const isCash = (mint: string) => STABLECOINS.has(mint);

interface Buy {
  mint: string;
  at: number;
  price: number;
}

/** Trades oldest first, with the dollar price paid for each buy of a non-stable token. */
function buysOf(trades: WalletTrade[]): Buy[] {
  return trades.flatMap((trade) =>
    !isCash(trade.to.mint) && trade.valueUsd && trade.to.amount > 0
      ? [
          {
            mint: trade.to.mint,
            at: Date.parse(trade.time),
            price: trade.valueUsd / trade.to.amount,
          },
        ]
      : [],
  );
}

/**
 * Trader personality badges from a wallet's history. They are for fun and never a score of skill.
 * `trades` come newest first; `stableShare` is the fraction of the portfolio held in stablecoins.
 */
export function findBadges(input: {
  trades: WalletTrade[];
  stableShare: number;
  heldMints: string[];
  now: number;
}): Badge[] {
  const { stableShare, heldMints, now } = input;
  const trades = input.trades.toReversed();
  const badges: Badge[] = [];
  const buys = buysOf(trades);

  // Bought something at least six months ago and still holds it, having never sold any of it.
  const sold = new Set(trades.map((trade) => trade.from.mint));
  const kept = heldMints.filter(
    (mint) =>
      !isCash(mint) &&
      !sold.has(mint) &&
      buys.some((buy) => buy.mint === mint && now - buy.at >= 180 * DAY),
  );
  if (kept.length > 0) {
    badges.push({
      id: 'diamond_hands',
      name: 'Diamond Hands',
      reason: 'You have held a token for over six months without selling any of it.',
    });
  }

  // Bought again at a price at least 10% under the average of earlier buys, twice or more.
  const seen = new Map<string, number[]>();
  let dips = 0;
  for (const buy of buys) {
    const earlier = seen.get(buy.mint) ?? [];
    if (earlier.length > 0) {
      const average = earlier.reduce((a, b) => a + b, 0) / earlier.length;
      if (buy.price <= average * 0.9) dips += 1;
    }
    seen.set(buy.mint, [...earlier, buy.price]);
  }
  if (dips >= 2) {
    badges.push({
      id: 'dip_sniper',
      name: 'Dip Sniper',
      reason: `You bought more of a token after a price drop ${dips} times.`,
    });
  }

  if (stableShare >= 0.4) {
    badges.push({
      id: 'stablecoin_saver',
      name: 'Stablecoin Saver',
      reason: `${Math.round(stableShare * 100)}% of your wallet sits in stablecoins.`,
    });
  }

  // Sold something within a day of buying it, three times or more.
  const lastBuy = new Map<string, number>();
  let flips = 0;
  for (const trade of trades) {
    const at = Date.parse(trade.time);
    const bought = lastBuy.get(trade.from.mint);
    if (!isCash(trade.from.mint) && bought !== undefined && at - bought <= DAY) flips += 1;
    if (!isCash(trade.to.mint)) lastBuy.set(trade.to.mint, at);
  }
  if (flips >= 3) {
    badges.push({
      id: 'quick_flipper',
      name: 'Quick Flipper',
      reason: `You sold within a day of buying ${flips} times.`,
    });
  }

  const tokens = new Set(buys.map((buy) => buy.mint));
  if (tokens.size >= 8) {
    badges.push({
      id: 'explorer',
      name: 'Explorer',
      reason: `You have bought ${tokens.size} different tokens.`,
    });
  }
  return badges;
}
