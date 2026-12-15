import { describe, expect, it } from 'vitest';

import { routeForIncoming } from './incoming';

const SHOP = 'So11111111111111111111111111111111111111112';

describe('routeForIncoming', () => {
  it('opens a Solana Pay link on the payment screen', () => {
    const link = `solana:${SHOP}?amount=4&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`;
    expect(routeForIncoming(link)).toBe(`/pay?request=${encodeURIComponent(link)}`);
  });
  it('sends an unreadable payment link home', () => {
    expect(routeForIncoming('solana:nonsense')).toBe('/');
  });
  it('leaves app links alone', () => {
    expect(routeForIncoming('/token/abc')).toBe('/token/abc');
  });
});
