import { describe, expect, it } from 'vitest';

import { isSolanaAddress, parseTokenInput, SOL_MINT } from './tokens';

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

describe('isSolanaAddress', () => {
  it('is false, not a crash, for anything that is not a string', () => {
    for (const value of [undefined, null, 5, {}, []]) expect(isSolanaAddress(value)).toBe(false);
  });
  it('accepts 32-byte base58 addresses only', () => {
    expect(isSolanaAddress(BONK)).toBe(true);
    expect(isSolanaAddress(SOL_MINT)).toBe(true);
    expect(isSolanaAddress('11111111111111111111111111111111')).toBe(true);
    expect(isSolanaAddress(BONK.slice(0, 35))).toBe(false);
    expect(isSolanaAddress(`${BONK.slice(0, -1)}0`)).toBe(false);
    expect(isSolanaAddress('z'.repeat(44))).toBe(false);
  });
});

describe('parseTokenInput', () => {
  it.each([
    [` ${BONK}\n`, { kind: 'mint', mint: BONK }],
    ['$BONK', { kind: 'symbol', symbol: 'bonk' }],
    ['Bonk', { kind: 'word', word: 'bonk' }],
    ['usd-coin', { kind: 'coinId', coinId: 'usd-coin' }],
    [`solana:${WALLET}?amount=1&spl-token=${BONK}`, { kind: 'mint', mint: BONK }],
    [`solana:${WALLET}?amount=1`, { kind: 'mint', mint: SOL_MINT }],
    [`https://solscan.io/token/${BONK}?cluster=mainnet`, { kind: 'mint', mint: BONK }],
    [`https://birdeye.so/solana/token/${BONK}`, { kind: 'mint', mint: BONK }],
    [`https://pump.fun/coin/${BONK}`, { kind: 'mint', mint: BONK }],
    ['https://www.coingecko.com/en/coins/bonk', { kind: 'coinId', coinId: 'bonk' }],
  ])('reads %s', (input, expected) => {
    expect(parseTokenInput(input)).toEqual(expected);
  });

  it.each([
    '',
    'two words',
    `https://evil.example/token/${BONK}`,
    `https://solscan.io.evil.example/token/${BONK}`,
    'https://solscan.io/token/nonsense',
    'solana:https%3A%2F%2Fshop.example%2Fpay',
    `solana:${WALLET}?spl-token=nonsense`,
  ])('rejects %j', (input) => {
    expect(parseTokenInput(input)).toBeUndefined();
  });
});
