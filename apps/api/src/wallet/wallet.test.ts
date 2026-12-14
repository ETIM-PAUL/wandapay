import { SOL_MINT } from '@wandapay/shared';
import { describe, expect, it } from 'vitest';

import { type Movement, type ParsedTransaction, readMovement } from './chain';
import { priceMovement, profitAndLoss } from './pnl';

const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOL = 1e9;
const RENT = 2_039_280;

const tokens = (accountIndex: number, mint: string, amount: number, owner = WALLET) => ({
  accountIndex,
  mint,
  owner,
  uiTokenAmount: { amount: String(amount * 1e6), decimals: 6 },
});

/** Accounts: the wallet (which pays the fee), its token account, and someone else. */
const transaction = (meta: Partial<NonNullable<ParsedTransaction['meta']>>): ParsedTransaction => ({
  blockTime: 1_000,
  meta: {
    err: null,
    fee: 5_000,
    preBalances: [2 * SOL, 0, SOL],
    postBalances: [2 * SOL - 5_000, 0, SOL],
    ...meta,
  },
  transaction: { message: { accountKeys: [{ pubkey: WALLET }, 'account', 'other'] } },
});

describe('reading a transaction', () => {
  it('sees a buy with SOL, leaving out the fee and the deposit for the new token account', () => {
    const tx = transaction({
      postBalances: [SOL - RENT - 5_000, RENT, 2 * SOL],
      postTokenBalances: [tokens(1, BONK, 500)],
    });
    expect(readMovement(WALLET, 'a', tx)).toEqual({
      signature: 'a',
      time: 1_000,
      changes: [
        { mint: BONK, amount: 500 },
        { mint: SOL_MINT, amount: -1 },
      ],
    });
  });

  it('treats a token-for-token swap as two sides, not three', () => {
    const tx = transaction({
      postBalances: [2 * SOL - 5_000 - RENT, 0, SOL],
      preTokenBalances: [tokens(1, USDC, 100)],
      postTokenBalances: [tokens(1, USDC, 40), tokens(2, BONK, 500)],
    });
    expect(readMovement(WALLET, 'a', tx)?.changes).toEqual([
      { mint: USDC, amount: -60 },
      { mint: BONK, amount: 500 },
    ]);
  });

  it('ignores failed transactions and other people’s tokens', () => {
    expect(readMovement(WALLET, 'a', transaction({ err: 'failed' }))).toBeNull();
    const theirs = transaction({ postTokenBalances: [tokens(2, BONK, 500, 'someone')] });
    expect(readMovement(WALLET, 'a', theirs)).toBeNull();
  });
});

const move = (time: number, ...changes: [string, number][]): Movement => ({
  signature: String(time),
  time,
  changes: changes.map(([mint, amount]) => ({ mint, amount })),
});
const price = (movements: Movement[]) => movements.map((m) => priceMovement(m, () => 100));

describe('profit and loss', () => {
  it('uses the average cost of everything bought', () => {
    const rows = profitAndLoss(
      price([
        move(1, [USDC, -10], [BONK, 100]),
        move(2, [USDC, -30], [BONK, 100]),
        // Average cost is now 0.20 each.
        move(3, [BONK, -50], [USDC, 25]),
      ]),
      { [BONK]: 150 },
      { [BONK]: 0.3 },
    );
    expect(rows).toEqual([
      {
        mint: BONK,
        realizedUsd: 15,
        unrealizedUsd: expect.closeTo(15) as number,
        boughtUsd: 40,
        soldUsd: 25,
        buys: 2,
        sells: 1,
        partial: false,
      },
    ]);
  });

  it('values trades against SOL with the price at the time', () => {
    const rows = profitAndLoss(
      price([move(1, [USDC, -90], [SOL_MINT, 1]), move(2, [SOL_MINT, -0.5], [BONK, 1000])]),
      { [SOL_MINT]: 0.5, [BONK]: 1000 },
      { [SOL_MINT]: 100, [BONK]: 0.06 },
    );
    const byMint = Object.fromEntries(rows.map((row) => [row.mint, row]));
    // Half the SOL, bought at 90, was spent when it was worth 100.
    expect(byMint[SOL_MINT]).toMatchObject({ realizedUsd: 5, unrealizedUsd: 5 });
    expect(byMint[BONK]!.unrealizedUsd).toBeCloseTo(10);
  });

  it('leaves tokens of unknown cost out, and says so', () => {
    const [row] = profitAndLoss(
      price([
        move(1, [BONK, 900]),
        move(2, [USDC, -10], [BONK, 100]),
        move(3, [BONK, -300], [USDC, 60]),
      ]),
      { [BONK]: 700 },
      { [BONK]: 1 },
    );
    // Only 100 of the 300 sold have a known cost: a third of the proceeds, less what they cost.
    expect(row).toMatchObject({ realizedUsd: 10, unrealizedUsd: 0, partial: true });
  });

  it('moves cost out with a token that is sent away', () => {
    const [row] = profitAndLoss(
      price([move(1, [USDC, -10], [BONK, 100]), move(2, [BONK, -60])]),
      { [BONK]: 40 },
      { [BONK]: 0.2 },
    );
    expect(row!.unrealizedUsd).toBeCloseTo(4);
    expect(row!.partial).toBe(false);
  });

  it('makes no claim about a swap neither side of which has a price', () => {
    const rows = profitAndLoss(price([move(1, [WIF, -5], [BONK, 100])]), { [BONK]: 100 }, {});
    expect(rows).toEqual([]);
  });
});
