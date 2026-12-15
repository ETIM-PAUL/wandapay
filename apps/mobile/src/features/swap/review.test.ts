import type { SwapQuoteResponse } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { needsAcknowledgement, needsPayAcknowledgement, secondsLeft } from './review';

const TOKEN = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const SOL = 'So11111111111111111111111111111111111111112';

function quote(change: Partial<SwapQuoteResponse>): SwapQuoteResponse {
  return {
    mint: TOKEN,
    side: 'buy',
    pay: { mint: SOL, amount: '1', usd: 1 },
    receive: { mint: TOKEN, amount: '1', usd: 1 },
    expiresIn: 30,
    safety: { verdict: 'safe' },
    ...change,
  } as SwapQuoteResponse;
}

describe('swap review', () => {
  it('asks before buying anything that is not safe, or could not be checked', () => {
    expect(needsAcknowledgement(quote({}))).toBe(false);
    expect(needsAcknowledgement(quote({ safety: { verdict: 'caution' } as never }))).toBe(true);
    expect(needsAcknowledgement(quote({ safety: { verdict: 'risky' } as never }))).toBe(true);
    expect(needsAcknowledgement(quote({ safety: null }))).toBe(true);
  });

  it('never gets in the way of selling', () => {
    expect(
      needsAcknowledgement(quote({ side: 'sell', safety: { verdict: 'risky' } as never })),
    ).toBe(false);
  });

  it('does not ask about SOL or USDC', () => {
    expect(needsAcknowledgement(quote({ mint: SOL, safety: null }))).toBe(false);
  });

  it('counts down and stops at zero', () => {
    expect(secondsLeft({ expiresIn: 30 }, 1000, 1000)).toBe(30);
    expect(secondsLeft({ expiresIn: 30 }, 1000, 11_000)).toBe(20);
    expect(secondsLeft({ expiresIn: 30 }, 1000, 99_000)).toBe(0);
  });
});

describe('payment review', () => {
  it('asks only when paying with a token that is not known safe', () => {
    expect(needsPayAcknowledgement({ pay: { mint: SOL }, safety: null })).toBe(false);
    expect(needsPayAcknowledgement({ pay: { mint: TOKEN }, safety: { verdict: 'safe' } })).toBe(
      false,
    );
    expect(needsPayAcknowledgement({ pay: { mint: TOKEN }, safety: { verdict: 'risky' } })).toBe(
      true,
    );
    expect(needsPayAcknowledgement({ pay: { mint: TOKEN }, safety: null })).toBe(true);
  });
});
