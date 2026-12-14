import { describe, expect, it } from 'vitest';

import { chartPoints } from './chart-points';
import { readScanInput } from './scan-input';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

describe('what a scan asks for', () => {
  it('looks up addresses, tickers and token links', () => {
    for (const raw of [` ${BONK} `, '$bonk', `https://solscan.io/token/${BONK}`]) {
      expect(readScanInput(raw)).toEqual({ kind: 'token', query: raw.trim() });
    }
  });

  it('tells a payment request apart from a token', () => {
    const request = `solana:${WALLET}?amount=1&spl-token=${BONK}`;
    expect(readScanInput(request)).toEqual({ kind: 'payment', query: request });
  });

  it('says why something cannot be used', () => {
    expect(readScanInput('https://example.com/free-money')).toMatchObject({ kind: 'unknown' });
    expect(readScanInput('solana:https%3A%2F%2Fshop.example%2Fpay')).toMatchObject({
      kind: 'unknown',
      message: expect.stringContaining('payment link') as string,
    });
    expect(readScanInput('   ')).toMatchObject({ kind: 'unknown' });
  });
});

describe('chart line', () => {
  it('runs left to right with the highest price at the top', () => {
    expect(chartPoints([1, 3, 2], 100, 54)).toBe('0.0,52.0 50.0,2.0 100.0,27.0');
  });

  it('draws a flat price through the middle and nothing for a single point', () => {
    expect(chartPoints([5, 5], 10, 40)).toBe('0.0,20.0 10.0,20.0');
    expect(chartPoints([5], 10, 40)).toBeNull();
  });
});
