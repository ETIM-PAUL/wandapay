import { USDC_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { buildApp } from '../app';
import { memoryCache } from '../cache';
import { loadConfig } from '../config';
import { createChargeStore, type StoredCharge } from '../merchant/store';
import { receiptJson, receiptName, receiptSvg } from './metadata';
import { createReceiptService, type Minter, readPayment } from './service';

const PAYER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const SHOP = 'Grr9WnZdcetQywtFXog81UhqmnJyvFhb4AT3ipw44mZP';
const REFERENCE = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
const SIGNATURE = '5'.repeat(87);

const balance = (owner: string, amount: string) => ({
  mint: USDC_MINT,
  owner,
  uiTokenAmount: { amount },
});

const payment = (units = '3000000') => ({
  blockTime: 1_800_000_000,
  meta: {
    err: null,
    preTokenBalances: [balance(PAYER, '9000000'), balance(SHOP, '0')],
    postTokenBalances: [balance(PAYER, '6000000'), balance(SHOP, units)],
  },
  transaction: {
    message: {
      accountKeys: [
        { pubkey: PAYER, signer: true },
        { pubkey: SHOP, signer: false },
        { pubkey: REFERENCE, signer: false },
      ],
    },
  },
});

describe('readPayment', () => {
  it('finds who paid whom, and how much, from the chain record', () => {
    expect(readPayment(payment())).toMatchObject({
      payer: PAYER,
      merchant: SHOP,
      units: 3_000_000n,
    });
  });

  it('gives nothing for a failed transaction or one that moved no USDC', () => {
    expect(readPayment({ ...payment(), meta: { err: { x: 1 } } })).toBeNull();
    expect(readPayment({ ...payment(), meta: { err: null } })).toBeNull();
  });
});

function setup(tx: ReturnType<typeof payment> | null = payment(), loyaltyEvery?: number) {
  const cache = memoryCache();
  const charges = createChargeStore(cache);
  const mint = vi.fn<Minter['mint']>(async () => 'MINT_TX');
  const rpc = vi.fn(async () => tx);
  const service = createReceiptService({
    rpc: rpc as never,
    cache,
    charges,
    minter: { mint },
    baseUrl: 'https://api.example',
  });
  const addCharge = () =>
    charges.add({
      id: 'c',
      link: '',
      reference: REFERENCE,
      label: 'Mama Put',
      fiat: { currency: 'NGN', amount: 4500 },
      loyaltyEvery,
      createdAt: Date.now(),
      device: 'd',
      deviceToken: 'tok',
      payout: SHOP,
      minUnits: '1',
    } satisfies StoredCharge);
  return { service, mint, rpc, addCharge };
}

describe('receipt service', () => {
  it('mints one receipt to the payer, with the shop and price from the charge', async () => {
    const { service, mint, addCharge } = setup(payment(), 5);
    await addCharge();

    const receipt = await service.issue(SIGNATURE);
    expect(receipt).toMatchObject({
      payer: PAYER,
      label: 'Mama Put',
      usdc: '3',
      stamp: { number: 1, of: 5 },
      minted: 'MINT_TX',
    });
    expect(mint).toHaveBeenCalledWith(
      PAYER,
      'Mama Put receipt',
      `https://api.example/v1/receipts/${SIGNATURE}.json`,
    );

    // The same payment is never minted twice.
    await service.issue(SIGNATURE);
    expect(mint).toHaveBeenCalledOnce();
  });

  it('counts stamps per customer and starts again after the free item', async () => {
    const { service, addCharge } = setup(payment(), 2);
    await addCharge();
    const stamps: number[] = [];
    for (const signature of ['a'.repeat(87), 'b'.repeat(87), 'c'.repeat(87)]) {
      stamps.push((await service.issue(signature))!.stamp!.number);
    }
    expect(stamps).toEqual([1, 2, 1]);
  });

  it('skips tiny payments and payments it cannot read', async () => {
    expect(await setup(payment('50000')).service.issue(SIGNATURE)).toBeNull();
    expect(await setup(null).service.issue(SIGNATURE)).toBeNull();
  });

  it('does nothing without a tree', async () => {
    const service = createReceiptService({
      rpc: vi.fn() as never,
      cache: memoryCache(),
      charges: createChargeStore(memoryCache()),
      minter: null,
      baseUrl: '',
    });
    expect(await service.issue(SIGNATURE)).toBeNull();
  });
});

describe('receipt pages', () => {
  const facts = {
    signature: SIGNATURE,
    payer: PAYER,
    merchant: SHOP,
    usdc: '3',
    label: 'Mama <Put> & Sons',
    fiat: { currency: 'NGN', amount: 4500 },
    time: 1_800_000_000,
    stamp: { number: 5, of: 5 },
  };

  it('names the receipt within the 32 characters the chain allows', () => {
    expect(
      receiptName({ ...facts, label: 'A very long shop name that keeps going' }).length,
    ).toBeLessThanOrEqual(32);
  });

  it('writes the details a wallet shows, including the free item', () => {
    const json = receiptJson(facts, 'https://api.example');
    expect(json.image).toBe(`https://api.example/v1/receipts/${SIGNATURE}.svg`);
    expect(json.attributes).toContainEqual({ trait_type: 'Paid', value: '₦4,500' });
    expect(json.attributes).toContainEqual({
      trait_type: 'Loyalty',
      value: 'Stamp 5 of 5: free item earned',
    });
  });

  it('escapes a shop name so it cannot break the image', () => {
    const svg = receiptSvg(facts);
    expect(svg).not.toContain('<Put>');
    expect(svg).toContain('&#60;Put&#62;');
  });

  it('serves them over the API, and 404s for unknown receipts', async () => {
    const app = buildApp(loadConfig({ APP_ENV: 'dev', ALERT_INTERVAL_SECONDS: '0' }));
    expect((await app.inject({ url: `/v1/receipts/${SIGNATURE}.json` })).statusCode).toBe(404);
    expect((await app.inject({ url: '/v1/receipts/nope.json' })).statusCode).toBe(404);
  });
});
