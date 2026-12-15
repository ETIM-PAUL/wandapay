import { describe, expect, it } from 'vitest';

import { findBadges } from './badges';
import { USDC_MINT as USDC } from './swap';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 15);
const buy = (mint: string, daysAgo: number, usd: number, amount: number) => ({
  signature: `${mint}${daysAgo}`,
  time: new Date(now - daysAgo * DAY).toISOString(),
  from: { mint: USDC, symbol: 'USDC', amount: usd },
  to: { mint, symbol: 'T', amount },
  valueUsd: usd,
});

describe('findBadges', () => {
  it('gives Diamond Hands for an old buy never sold', () => {
    const badges = findBadges({
      trades: [buy('A', 200, 10, 10)],
      stableShare: 0,
      heldMints: ['A'],
      now,
    });
    expect(badges.map((b) => b.id)).toContain('diamond_hands');
  });
  it('does not when a recent buy', () => {
    const badges = findBadges({
      trades: [buy('A', 20, 10, 10)],
      stableShare: 0,
      heldMints: ['A'],
      now,
    });
    expect(badges).toEqual([]);
  });
  it('gives Dip Sniper for two cheaper re-buys', () => {
    // prices 1.0, 0.8, 0.6 per token (newest first below)
    const trades = [buy('A', 1, 6, 10), buy('A', 5, 8, 10), buy('A', 10, 10, 10)];
    const badges = findBadges({ trades, stableShare: 0, heldMints: [], now });
    expect(badges.map((b) => b.id)).toContain('dip_sniper');
  });
  it('gives Stablecoin Saver from the share held', () => {
    expect(findBadges({ trades: [], stableShare: 0.5, heldMints: [], now })[0]?.id).toBe(
      'stablecoin_saver',
    );
  });
  it('gives Explorer for eight tokens', () => {
    const trades = Array.from({ length: 8 }, (_, i) => buy(`M${i}`, i + 1, 1, 1));
    expect(findBadges({ trades, stableShare: 0, heldMints: [], now }).map((b) => b.id)).toContain(
      'explorer',
    );
  });
});
