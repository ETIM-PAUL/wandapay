import { describe, expect, it } from 'vitest';

import { assess, type MintFacts, type TokenFacts } from './assess';
import { moneyWriter } from './money';

const clean: MintFacts = {
  canMintMore: false,
  canFreeze: false,
  canSeize: false,
  blocksTransfers: false,
  hasTransferHook: false,
  transferFeePercent: 0,
};

const solid: TokenFacts = {
  issuer: null,
  marketCapUsd: 100_000_000,
  chain: clean,
  top10Percent: 20,
  honeypot: false,
  market: { liquidityUsd: 5_000_000, ageDays: 400, sellShare: 0.5 },
  swap: { status: 'ok', lossPercent: 0.4 },
};

const money = moneyWriter({ currency: 'NGN', rate: 1000, approximate: false });
const judge = (facts: Partial<TokenFacts>) => assess({ ...solid, ...facts }, money);
const young = { liquidityUsd: 50_000, ageDays: 2, sellShare: 0.5 };

describe('assess', () => {
  it('calls a clean, deep, old token safe, with reasons', () => {
    const { verdict, reasons } = judge({});
    expect(verdict).toBe('safe');
    expect(reasons.length).toBeGreaterThanOrEqual(3);
    expect(reasons.map((reason) => reason.text)).toContain('There is ₦5B in its trading pools.');
  });

  it.each<[string, Partial<TokenFacts>]>([
    ['freeze power', { marketCapUsd: null, chain: { ...clean, canFreeze: true } }],
    ['seize power', { chain: { ...clean, canSeize: true } }],
    ['blocked transfers', { chain: { ...clean, blocksTransfers: true } }],
    ['a heavy tax', { chain: { ...clean, transferFeePercent: 25 } }],
    ['a honeypot', { honeypot: true }],
    ['no way to sell', { swap: { status: 'cannotSell' } }],
    ['a big swap loss', { swap: { status: 'ok', lossPercent: 30 } }],
    ['no pools', { market: null }],
    ['almost no liquidity', { market: { liquidityUsd: 900, ageDays: 400, sellShare: 0.5 } }],
    ['a few owners of a new token', { marketCapUsd: null, top10Percent: 80, market: young }],
  ])('calls %s risky', (_name, facts) => {
    expect(judge(facts).verdict).toBe('risky');
  });

  it.each<[string, Partial<TokenFacts>]>([
    ['more can be minted', { marketCapUsd: null, chain: { ...clean, canMintMore: true } }],
    ['little liquidity', { market: { liquidityUsd: 50_000, ageDays: 400, sellShare: 0.5 } }],
    ['a new pool', { market: { liquidityUsd: 500_000, ageDays: 0, sellShare: 0.5 } }],
    [
      'heavy selling of a small token',
      { marketCapUsd: null, market: { liquidityUsd: 500_000, ageDays: 400, sellShare: 0.8 } },
    ],
    ['a moderate swap loss', { swap: { status: 'ok', lossPercent: 5 } }],
    ['an untested swap', { swap: { status: 'unknown' } }],
    ['unknown holders', { top10Percent: null }],
    ['unreadable powers', { chain: null }],
    ['an established token a few wallets own', { top10Percent: 85 }],
  ])('calls %s caution', (_name, facts) => {
    expect(judge(facts).verdict).toBe('caution');
  });

  it('expects a stablecoin issuer to be able to freeze, and says so', () => {
    const { verdict, reasons } = judge({
      issuer: 'Circle',
      chain: { ...clean, canFreeze: true, canMintMore: true },
      top10Percent: 45,
    });
    expect(verdict).toBe('safe');
    expect(reasons[0]?.text).toContain('Circle');
  });

  it('does not mark a big token down for a few minutes of selling', () => {
    const market = { liquidityUsd: 5_000_000, ageDays: 400, sellShare: 0.9 };
    expect(judge({ market }).verdict).toBe('safe');
  });

  it('gives at most five reasons, worst first', () => {
    const { reasons } = judge({
      marketCapUsd: null,
      honeypot: true,
      chain: { ...clean, canFreeze: true, canMintMore: true, transferFeePercent: 2 },
      top10Percent: 90,
      market: { liquidityUsd: 500, ageDays: 0, sellShare: 0.9 },
    });
    expect(reasons).toHaveLength(5);
    expect(reasons.every((reason) => reason.level === 'risk' || reason.level === 'warning')).toBe(
      true,
    );
    expect(reasons[0]?.level).toBe('risk');
  });
});
