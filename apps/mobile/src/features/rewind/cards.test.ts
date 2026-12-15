import { describe, expect, it } from 'vitest';

import type { RewindResponse } from '../../../../../packages/shared/src/rewind';
import { isWrappedSeason, shareText, storyCards } from './cards';

const data = (over: Partial<RewindResponse['stats']> = {}): RewindResponse => ({
  currency: 'NGN',
  rate: 1500,
  approximate: false,
  address: 'x',
  moments: [],
  badges: [],
  attribution: 'Data by CoinGecko API',
  stats: {
    period: 'week',
    from: '2026-12-07T00:00:00Z',
    to: '2026-12-14T00:00:00Z',
    trades: 3,
    volumeUsd: 100,
    realizedUsd: 10,
    unrealizedUsd: -2,
    topToken: { mint: 'M', symbol: 'BONK', trades: 2 },
    best: { kind: 'sold', mint: 'M', symbol: 'BONK', usd: 10, percent: 25 },
    tokens: 2,
    complete: true,
    ...over,
  },
});

describe('storyCards', () => {
  it('shows naira profit and loss', () => {
    const pnl = storyCards(data(), 'NGN').find((card) => card.id === 'pnl');
    expect(pnl?.headline).toBe('+₦15,000');
    expect(pnl?.detail).toContain('-₦3,000');
  });
  it('names the best move', () => {
    const best = storyCards(data(), 'NGN').find((card) => card.id === 'best');
    expect(best?.headline).toBe('BONK +₦15,000');
  });
  it('says so when nothing was traded', () => {
    const cards = storyCards(data({ trades: 0, best: null, topToken: null }), 'NGN');
    expect(cards.map((card) => card.id)).toEqual(['intro', 'quiet']);
  });
  it('names the year edition', () => {
    expect(storyCards(data({ period: 'year' }), 'NGN')[0]?.kicker).toBe('Crypto Wrapped');
  });
  it('warns while history is still loading', () => {
    expect(storyCards(data({ complete: false }), 'NGN')[0]?.detail).toContain('may grow');
  });
});

describe('sharing', () => {
  it('credits CoinGecko', () => {
    expect(shareText(data(), 'NGN')).toContain('Data by CoinGecko API');
  });
  it('offers Wrapped in December only', () => {
    expect(isWrappedSeason(Date.UTC(2026, 11, 15))).toBe(true);
    expect(isWrappedSeason(Date.UTC(2026, 5, 15))).toBe(false);
  });
});
