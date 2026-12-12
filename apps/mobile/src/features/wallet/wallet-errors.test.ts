import { describe, expect, it } from 'vitest';

import { describeWalletError, shortAddress } from './wallet-errors';

function sdkError(code: string) {
  return Object.assign(new Error(`sdk: ${code}`), { code });
}

describe('describeWalletError', () => {
  it('says nothing when the user cancelled', () => {
    expect(describeWalletError(sdkError('cancelled'))).toBeNull();
  });

  it('tells the user to install a wallet when there is none', () => {
    expect(describeWalletError(sdkError('no-wallet-found'))).toMatch(/Install one/);
  });

  it('explains a declined connection', () => {
    expect(describeWalletError(sdkError('authorization-declined'))).toMatch(/declined/);
  });

  it('passes through the message of an unknown failure', () => {
    expect(describeWalletError(sdkError('wallet-error'))).toBe(
      'Your wallet reported a problem: sdk: wallet-error',
    );
    expect(describeWalletError('???')).toMatch(/Try again/);
  });
});

describe('shortAddress', () => {
  it('keeps the ends of a long address', () => {
    expect(shortAddress('GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1')).toBe('Gsbw…ZoP1');
  });

  it('leaves a short string alone', () => {
    expect(shortAddress('abc')).toBe('abc');
  });
});
