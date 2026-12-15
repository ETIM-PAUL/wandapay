import { parsePayRequest, USDC_MINT } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import type { Notifier } from '../alerts/push';
import { buildApp } from '../app';
import { memoryCache } from '../cache';
import { loadConfig } from '../config';
import { createChargeStore, type StoredCharge } from './store';
import { createChargeWatcher, usdcGained } from './watcher';

const SHOP = 'Grr9WnZdcetQywtFXog81UhqmnJyvFhb4AT3ipw44mZP';
const REFERENCE = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
const TOKEN = 'device-token-aaaaaaaaaaaaaaaaaaaa';

const balance = (owner: string, amount: string) => ({
  mint: USDC_MINT,
  owner,
  uiTokenAmount: { amount },
});

const transaction = (before: string, after: string, err: unknown = null) => ({
  meta: {
    err,
    preTokenBalances: [balance(SHOP, before)],
    postTokenBalances: [balance(SHOP, after)],
  },
});

function charge(change: Partial<StoredCharge> = {}): StoredCharge {
  return {
    id: 'c1',
    link: 'solana:x',
    reference: REFERENCE,
    label: 'Mama Put',
    fiat: { currency: 'NGN', amount: 4500 },
    createdAt: Date.now() - 1_000,
    device: 'd',
    deviceToken: TOKEN,
    payout: SHOP,
    minUnits: '2900000',
    ...change,
  };
}

describe('usdcGained', () => {
  it('counts only what the shop wallet gained, and nothing from a failed transaction', () => {
    expect(usdcGained(transaction('1000000', '4000000'), SHOP)).toBe(3_000_000n);
    expect(
      usdcGained(transaction('1000000', '4000000', { InstructionError: [0, 'x'] }), SHOP),
    ).toBe(0n);
    expect(usdcGained(transaction('1000000', '4000000'), REFERENCE)).toBe(0n);
  });
});

function watcher(
  tx: ReturnType<typeof transaction> | null,
  signatures = [{ signature: 'SIG', err: null }],
) {
  const store = createChargeStore(memoryCache());
  const send = vi.fn<Notifier['send']>(async () => 'sent');
  const rpc = vi.fn(async (method: string) =>
    method === 'getSignaturesForAddress' ? signatures : tx,
  );
  return {
    store,
    send,
    watcher: createChargeWatcher({
      store,
      rpc: rpc as never,
      notifier: { configured: true, send },
      now: () => Date.now(),
    }),
  };
}

describe('charge watcher', () => {
  it('marks a paid charge and pushes the amount in the shop currency', async () => {
    const { store, send, watcher: w } = watcher(transaction('0', '3000000'));
    await store.add(charge());

    expect(await w.check()).toBe(1);
    const [saved] = await store.all();
    expect(saved).toMatchObject({
      paidAt: expect.any(Number) as number,
      signature: 'SIG',
      receivedUsdc: '3',
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Payment received', body: '₦4,500 received · Mama Put' }),
    );

    // Found paid once: it is not paid again.
    expect(await w.check()).toBe(0);
    expect(send).toHaveBeenCalledOnce();
  });

  it('lets one payment settle only one charge', async () => {
    const { store, watcher: w } = watcher(transaction('0', '3000000'));
    await store.add(charge({ id: 'c1' }));
    await store.add(charge({ id: 'c2' }));
    expect(await w.check()).toBe(1);
    expect((await store.all()).filter((c) => c.paidAt !== undefined)).toHaveLength(1);
  });

  it('ignores a payment made before the charge existed', async () => {
    const old = { ...transaction('0', '3000000'), blockTime: Math.floor(Date.now() / 1000) - 3600 };
    const { store, watcher: w } = watcher(old as never);
    await store.add(charge());
    expect(await w.check()).toBe(0);
  });

  it('ignores a payment that falls short of the price', async () => {
    const { store, send, watcher: w } = watcher(transaction('0', '1000000'));
    await store.add(charge());
    expect(await w.check()).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect((await store.all())[0]!.paidAt).toBeUndefined();
  });

  it('waits when nothing has been paid yet', async () => {
    const { store, watcher: w } = watcher(null, []);
    await store.add(charge());
    expect(await w.check()).toBe(0);
  });
});

describe('merchant routes', () => {
  const body = {
    deviceToken: TOKEN,
    payout: SHOP,
    label: 'Mama Put',
    fiat: { currency: 'USD', amount: 12.5 },
  };

  it('makes a Solana Pay link a payer can read, with its own reference', async () => {
    const app = buildApp(loadConfig({ APP_ENV: 'dev', ALERT_INTERVAL_SECONDS: '0' }));
    const reply = await app.inject({ method: 'POST', url: '/v1/merchant/charges', payload: body });
    expect(reply.statusCode).toBe(201);
    const charge = reply.json<{ link: string; reference: string }>();
    expect(parsePayRequest(charge.link)).toMatchObject({
      recipient: SHOP,
      splToken: USDC_MINT,
      references: [charge.reference],
      fiat: { currency: 'USD', amount: 12.5 },
      label: 'Mama Put',
    });
    expect(reply.json()).not.toHaveProperty('deviceToken');

    const mine = await app.inject({
      url: '/v1/merchant/charges',
      headers: { 'x-device-token': TOKEN },
    });
    expect(mine.json().charges).toHaveLength(1);
    const other = await app.inject({
      url: '/v1/merchant/charges',
      headers: { 'x-device-token': 'another-phone-token-bbbbbbbb' },
    });
    expect(other.json().charges).toEqual([]);
  });

  it('refuses a bad charge', async () => {
    const app = buildApp(loadConfig({ APP_ENV: 'dev', ALERT_INTERVAL_SECONDS: '0' }));
    for (const bad of [
      { ...body, payout: 'nope' },
      { ...body, fiat: { currency: 'USD', amount: 0 } },
      { ...body, fiat: { currency: 'usd', amount: 5 } },
      { ...body, fiat: { currency: 'USD', amount: 5.123 } },
    ]) {
      const reply = await app.inject({ method: 'POST', url: '/v1/merchant/charges', payload: bad });
      expect(reply.statusCode).toBe(400);
    }
  });
});
