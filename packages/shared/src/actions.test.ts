import { describe, expect, it } from 'vitest';

import { ACTION_PATHS, blinkLink } from './actions';

describe('blinkLink', () => {
  it('wraps the action URL for a Blink viewer', () => {
    const link = blinkLink('https://api.example.com/', ACTION_PATHS.buy, {
      mint: 'M',
      amount: '0.1',
    });
    expect(link.startsWith('https://dial.to/?action=')).toBe(true);
    const inner = decodeURIComponent(link.slice('https://dial.to/?action='.length));
    expect(inner).toBe('solana-action:https://api.example.com/v1/actions/buy?mint=M&amount=0.1');
  });
});
