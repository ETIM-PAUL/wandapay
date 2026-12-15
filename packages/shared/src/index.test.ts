import { describe, expect, it } from 'vitest';

import { normalizeCurrencyCode, parseAppEnv, parseCluster } from './index';

describe('currency codes', () => {
  it('uppercases valid codes', () => {
    expect(normalizeCurrencyCode('ngn')).toBe('NGN');
    expect(normalizeCurrencyCode(' USD ')).toBe('USD');
  });

  it('rejects anything that is not three letters', () => {
    for (const value of ['', 'NG', 'NGNN', 'N1N', '₦', undefined, 566]) {
      expect(normalizeCurrencyCode(value)).toBeUndefined();
    }
  });
});

describe('environment parsing', () => {
  it('defaults to prod on mainnet', () => {
    expect(parseAppEnv(undefined)).toBe('prod');
    expect(parseCluster('', parseAppEnv(''))).toBe('mainnet-beta');
  });

  it('keeps dev on devnet', () => {
    expect(parseCluster(undefined, 'dev')).toBe('devnet');
  });

  it('puts prod on mainnet unless overridden', () => {
    expect(parseCluster(undefined, 'prod')).toBe('mainnet-beta');
    expect(parseCluster('devnet', 'prod')).toBe('devnet');
  });

  it('rejects unknown values', () => {
    expect(() => parseAppEnv('production')).toThrow(/APP_ENV/);
    expect(() => parseCluster('testnet', 'dev')).toThrow(/SOLANA_CLUSTER/);
  });
});
