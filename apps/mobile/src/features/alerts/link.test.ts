import { describe, expect, it } from 'vitest';

import { swapLinkFrom } from './link';

const MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

describe('swapLinkFrom', () => {
  it('opens the swap the alert named', () => {
    expect(swapLinkFrom({ mint: MINT, side: 'sell', alertId: 'a' })).toEqual({
      mint: MINT,
      side: 'sell',
    });
    expect(swapLinkFrom({ mint: MINT })).toEqual({ mint: MINT, side: 'buy' });
  });

  it('ignores a push that is not one of ours', () => {
    expect(swapLinkFrom(undefined)).toBeNull();
    expect(swapLinkFrom({ mint: 'not-a-token' })).toBeNull();
    expect(swapLinkFrom('text')).toBeNull();
  });
});
