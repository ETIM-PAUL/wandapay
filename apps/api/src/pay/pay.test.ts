import { parsePayRequest, USDC_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import type { Simulation } from '../swap/guard';
import { createPayService } from './service';

const PAYER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const SHOP = 'Grr9WnZdcetQywtFXog81UhqmnJyvFhb4AT3ipw44mZP';
const BLOCKHASH = '4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi';

const request = (extra = '') =>
  parsePayRequest(`solana:${SHOP}?spl-token=${USDC_MINT}&amount=4${extra}`)!;

function simulation(shopGets: string, payerSpends = '4000000'): Simulation {
  const balance = (owner: string, amount: string) => ({
    mint: USDC_MINT,
    owner,
    uiTokenAmount: { amount },
  });
  return {
    err: null,
    preBalances: [1_000_000_000],
    postBalances: [997_000_000],
    preTokenBalances: [balance(PAYER, '10000000')],
    postTokenBalances: [
      balance(PAYER, String(10_000_000 - Number(payerSpends))),
      ...(shopGets === '0' ? [] : [balance(SHOP, shopGets)]),
    ],
  };
}

function service(sim: Simulation, rpcOverride?: (method: string) => unknown) {
  const rpc = vi.fn(async (method: string) => {
    const custom = rpcOverride?.(method);
    if (custom !== undefined) return custom;
    if (method === 'getLatestBlockhash') {
      return { value: { blockhash: BLOCKHASH, lastValidBlockHeight: 100 } };
    }
    return { value: { ...sim, unitsConsumed: 30_000 } };
  });
  return createPayService({
    rpc: rpc as never,
    wait: () => Promise.resolve(),
    decimals: async () => 6,
    usdPrice: async () => 1,
    fiatToUsd: async (_currency, amount) => amount / 1500,
  });
}

describe('pay service', () => {
  it('pays the exact USDC from a USDC balance', async () => {
    const quote = await service(simulation('4000000')).quote({
      request: request(),
      payWith: USDC_MINT,
      taker: PAYER,
      slippageBps: 100,
    });
    expect(quote).toMatchObject({
      payAmount: '4',
      merchantReceives: '4',
      changeUsdc: '0',
      expiresIn: 30,
    });
    expect(quote.transaction.length).toBeGreaterThan(100);
  });

  it('prices a link set in the shop currency, rounded up', async () => {
    const pay = service(simulation('4000000'));
    expect(
      await pay.owed(parsePayRequest(`solana:${SHOP}?spl-token=${USDC_MINT}&fiat=NGN:6000`)!),
    ).toBe(4_000_000n);
    expect(
      await pay.owed(parsePayRequest(`solana:${SHOP}?spl-token=${USDC_MINT}&fiat=NGN:5000`)!),
    ).toBe(3_333_334n);
  });

  it('refuses a payment that would not pay the shop in full', async () => {
    await expect(
      service(simulation('3999999')).quote({
        request: request(),
        payWith: USDC_MINT,
        taker: PAYER,
        slippageBps: 100,
      }),
    ).rejects.toThrow(/in full/);
  });

  it('refuses a payment that takes more than quoted', async () => {
    await expect(
      service(simulation('4000000', '9000000')).quote({
        request: request(),
        payWith: USDC_MINT,
        taker: PAYER,
        slippageBps: 100,
      }),
    ).rejects.toThrow(/more than the quote/);
  });

  it('stops a payment that would fail, such as to a frozen account', async () => {
    const failing = { ...simulation('0'), err: { InstructionError: [2, { Custom: 17 }] } };
    await expect(
      service(failing).quote({
        request: request(),
        payWith: USDC_MINT,
        taker: PAYER,
        slippageBps: 100,
      }),
    ).rejects.toThrow(/would fail/);
  });

  it('only takes USDC requests with an amount, and nothing huge', async () => {
    const pay = service(simulation('4000000'));
    await expect(pay.owed(parsePayRequest(`solana:${SHOP}`)!)).rejects.toThrow(/USDC/);
    await expect(
      pay.quote({
        request: request().amount
          ? parsePayRequest(`solana:${SHOP}?spl-token=${USDC_MINT}&amount=5000`)!
          : request(),
        payWith: USDC_MINT,
        taker: PAYER,
        slippageBps: 100,
      }),
    ).rejects.toThrow(/too large/);
  });

  it('reports a confirmed, a failed and an unconfirmed payment', async () => {
    const confirmed = service(simulation('0'), (method) =>
      method === 'sendTransaction'
        ? 'SIG'
        : method === 'getSignatureStatuses'
          ? { value: [{ err: null, confirmationStatus: 'confirmed' }] }
          : undefined,
    );
    await expect(confirmed.submit('tx')).resolves.toMatchObject({
      status: 'success',
      signature: 'SIG',
    });

    const failed = service(simulation('0'), (method) =>
      method === 'sendTransaction'
        ? 'SIG'
        : method === 'getSignatureStatuses'
          ? { value: [{ err: { InstructionError: [0, 'x'] } }] }
          : undefined,
    );
    await expect(failed.submit('tx')).resolves.toMatchObject({ status: 'failed' });

    const silent = service(simulation('0'), (method) =>
      method === 'sendTransaction'
        ? 'SIG'
        : method === 'getSignatureStatuses'
          ? { value: [null] }
          : undefined,
    );
    await expect(silent.submit('tx')).resolves.toMatchObject({
      status: 'unknown',
      signature: 'SIG',
    });
  });
});

describe('relay protection', () => {
  it('refuses to send a payment this service did not build', async () => {
    const service = createPayService({
      rpc: vi.fn() as never,
      issued: { remember: async () => undefined, has: async () => false },
      usdPrice: async () => 1,
      decimals: async () => 6,
      fiatToUsd: async () => 1,
    });
    await expect(service.submit('AAAA')).resolves.toMatchObject({ status: 'failed' });
  });
});
