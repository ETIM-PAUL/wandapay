import { SOL_MINT, USDC_MINT } from '@wandapay/shared';
import { getAddressEncoder, getBase64Decoder } from '@solana/kit';
import { describe, expect, it, vi } from 'vitest';

import { judge, type Simulation, SwapRefused, walletChanges } from './guard';
import { createSwapService, SwapError } from './service';

const TAKER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const MAKER = 'Grr9WnZdcetQywtFXog81UhqmnJyvFhb4AT3ipw44mZP';
const TOKEN = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

/** A legacy transaction with the given signers and no instructions. */
function transaction(...signers: string[]): string {
  const encode = getAddressEncoder();
  const bytes = [
    signers.length,
    ...new Uint8Array(64 * signers.length),
    signers.length,
    0,
    0,
    signers.length,
    ...signers.flatMap((address) => [...encode.encode(address as never)]),
    ...new Uint8Array(32),
    0,
  ];
  return getBase64Decoder().decode(new Uint8Array(bytes));
}

function simulation(change: Partial<Simulation> = {}): Simulation {
  return {
    err: null,
    preBalances: [1_000_000_000, 5_000_000_000],
    postBalances: [1_000_000_000, 4_950_000_000],
    preTokenBalances: [],
    postTokenBalances: [
      { mint: TOKEN, owner: TAKER, uiTokenAmount: { amount: '2779589' } },
      { mint: TOKEN, owner: MAKER, uiTokenAmount: { amount: '999' } },
    ],
    ...change,
  };
}

describe('swap guard', () => {
  const expected = {
    inputMint: SOL_MINT,
    outputMint: TOKEN,
    inAmount: 50_000_000n,
    outAmount: 2_779_589n,
    minOut: 2_700_000n,
  };

  it('reads the wallet balance changes and passes an honest swap', () => {
    const outcome = judge(walletChanges(simulation(), TAKER, 1), expected);
    expect(outcome).toEqual({ spent: 50_000_000n, received: 2_779_589n, networkCost: 0n });
  });

  it('refuses a swap that takes more than was asked', () => {
    const greedy = simulation({ postBalances: [1_000_000_000, 4_000_000_000] });
    expect(() => judge(walletChanges(greedy, TAKER, 1), expected)).toThrow(SwapRefused);
  });

  it('refuses a swap that pays out under the minimum', () => {
    const short = simulation({
      postTokenBalances: [{ mint: TOKEN, owner: TAKER, uiTokenAmount: { amount: '100' } }],
    });
    expect(() => judge(walletChanges(short, TAKER, 1), expected)).toThrow(/less than the minimum/);
  });

  it('refuses a swap that drains another coin', () => {
    const drain = simulation({
      preTokenBalances: [{ mint: USDC_MINT, owner: TAKER, uiTokenAmount: { amount: '5000000' } }],
    });
    expect(() => judge(walletChanges(drain, TAKER, 1), expected)).toThrow(/did not choose/);
  });

  it('counts network fees and rent when SOL is paid', () => {
    const costly = simulation({ postBalances: [1_000_000_000, 4_949_000_000] });
    expect(judge(walletChanges(costly, TAKER, 1), expected).networkCost).toBe(1_000_000n);
  });
});

function setup(order: object, sim: Simulation = simulation()) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(order), { status: 200 })),
  );
  const rpc = vi.fn(async (method: string) =>
    method === 'simulateTransaction' ? { value: sim } : { value: { decimals: 6 } },
  );
  const wait = vi.fn(() => Promise.resolve());
  const service = createSwapService({ rpc: rpc as never, fetch, wait, now: () => 1_000_000 });
  return { service, fetch, rpc };
}

const input = {
  inputMint: SOL_MINT,
  outputMint: TOKEN,
  amount: '0.05',
  slippageBps: 100,
  taker: TAKER,
};

const goodOrder = () => ({
  transaction: transaction(MAKER, TAKER),
  requestId: 'req-1',
  inAmount: '50000000',
  outAmount: '2779589',
  otherAmountThreshold: '2700000',
  priceImpactPct: '-0.0001',
  platformFee: { feeBps: 2 },
  inUsdValue: 2.77,
  outUsdValue: 2.78,
});

describe('swap service', () => {
  it('quotes from the simulated balances', async () => {
    const { service, fetch } = setup(goodOrder());
    const quote = await service.quote(input);

    expect(quote).toMatchObject({
      requestId: 'req-1',
      spent: '0.05',
      received: '2.779589',
      minimumReceive: '2.7',
      networkCostSol: '0',
      slippagePercent: 1,
      feePercent: 0.02,
      expiresIn: 30,
    });
    const url = String(fetch.mock.calls[0]![0]);
    expect(url).toContain('slippageBps=100');
    expect(url).toContain(`taker=${TAKER}`);
  });

  it('stops a swap whose simulation fails', async () => {
    const { service } = setup(goodOrder(), simulation({ err: { InstructionError: [0, 'x'] } }));
    await expect(service.quote(input)).rejects.toThrow(/would fail/);
  });

  it('refuses a transaction the wallet does not sign', async () => {
    const { service } = setup({ ...goodOrder(), transaction: transaction(MAKER) });
    await expect(service.quote(input)).rejects.toThrow(/cannot sign/);
  });

  it('refuses slippage above the limit and bad amounts', async () => {
    const { service } = setup(goodOrder());
    await expect(service.quote({ ...input, slippageBps: 900 })).rejects.toBeInstanceOf(SwapError);
    await expect(service.quote({ ...input, amount: '0' })).rejects.toThrow(/above zero/);
  });

  it('explains an empty balance', async () => {
    const { service } = setup({ transaction: '', requestId: 'r', outAmount: '1', errorCode: 1 });
    await expect(service.quote(input)).rejects.toThrow(/Not enough balance/);
  });

  it('reports what Jupiter says about the landed swap', async () => {
    const landed = setup({ status: 'Success', signature: 'abc' });
    await expect(landed.service.submit('tx', 'req-1')).resolves.toMatchObject({
      status: 'success',
      signature: 'abc',
    });
    const failed = setup({ status: 'Failed', code: -1005 });
    await expect(failed.service.submit('tx', 'req-1')).resolves.toMatchObject({
      status: 'failed',
      message: expect.stringContaining('Nothing was taken'),
    });
  });

  it('says it does not know when the answer never arrives', async () => {
    const service = createSwapService({
      rpc: vi.fn() as never,
      fetch: () => Promise.reject(new Error('offline')),
    });
    await expect(service.submit('tx', 'req-1')).resolves.toMatchObject({ status: 'unknown' });
  });
});
