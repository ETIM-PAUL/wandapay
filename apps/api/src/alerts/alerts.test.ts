import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { buildApp } from '../app';
import { memoryCache } from '../cache';
import { loadConfig } from '../config';
import { triggered } from './evaluate';
import { createFcmNotifier, type Notifier, parseServiceAccount } from './push';
import { createAlertStore, deviceKey, type StoredAlert } from './store';
import { createAlertWorker } from './worker';

const MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const TOKEN = 'device-token-aaaaaaaaaaaaaaaaaaaa';

function stored(change: Partial<StoredAlert> = {}): StoredAlert {
  return {
    id: 'a1',
    mint: MINT,
    symbol: 'jup',
    kind: 'price_above',
    threshold: 1,
    createdAt: 1,
    device: deviceKey(TOKEN),
    deviceToken: TOKEN,
    ...change,
  };
}

describe('triggered', () => {
  const none = { priceUsd: null, liquidityUsd: null, top10Percent: null };
  it('compares each kind against its own figure', () => {
    expect(triggered({ kind: 'price_above', threshold: 1 }, { ...none, priceUsd: 1.2 })).toBe(true);
    expect(triggered({ kind: 'price_below', threshold: 1 }, { ...none, priceUsd: 1.2 })).toBe(
      false,
    );
    expect(
      triggered({ kind: 'liquidity_below', threshold: 5e4 }, { ...none, liquidityUsd: 4e4 }),
    ).toBe(true);
    expect(triggered({ kind: 'holders_above', threshold: 60 }, { ...none, top10Percent: 61 })).toBe(
      true,
    );
  });
  it('never fires on a figure it could not read', () => {
    for (const kind of [
      'price_above',
      'price_below',
      'liquidity_below',
      'holders_above',
    ] as const) {
      expect(triggered({ kind, threshold: 1 }, none)).toBe(false);
    }
  });
});

function worker(alerts: StoredAlert[], notifier: Notifier, price = 2) {
  const store = createAlertStore(memoryCache());
  const ready = Promise.all(alerts.map((alert) => store.add(alert)));
  return {
    store,
    ready,
    worker: createAlertWorker({
      store,
      notifier,
      prices: async (mints) => Object.fromEntries(mints.map((mint) => [mint, { price }])),
      liquidity: async () => null,
      top10: async () => null,
      now: () => 1000,
    }),
  };
}

describe('alert worker', () => {
  it('sends a push that opens the swap, and fires only once', async () => {
    const send = vi.fn<Notifier['send']>(async () => 'sent');
    const { worker: w, ready, store } = worker([stored()], { configured: true, send });
    await ready;

    expect(await w.check()).toBe(1);
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0]).toMatchObject({
      token: TOKEN,
      data: { alertId: 'a1', mint: MINT, side: 'sell' },
    });
    expect(send.mock.calls[0]![0].body).toContain('JUP price rises above $1');
    expect((await store.all())[0]!.firedAt).toBe(1000);

    expect(await w.check()).toBe(0);
    expect(send).toHaveBeenCalledOnce();
  });

  it('keeps the alert when the push fails, and drops a phone that is gone', async () => {
    const failing = worker([stored()], { configured: true, send: async () => 'failed' });
    await failing.ready;
    expect(await failing.worker.check()).toBe(0);
    expect((await failing.store.all())[0]!.firedAt).toBeUndefined();

    const gone = worker([stored()], { configured: true, send: async () => 'gone' });
    await gone.ready;
    await gone.worker.check();
    expect(await gone.store.all()).toEqual([]);
  });

  it('leaves alerts alone while the price is on the right side', async () => {
    const send = vi.fn<Notifier['send']>(async () => 'sent');
    const calm = worker([stored({ threshold: 5 })], { configured: true, send });
    await calm.ready;
    expect(await calm.worker.check()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('FCM notifier', () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const account = { project_id: 'demo', client_email: 'a@demo.iam', private_key: privateKey };

  it('signs in with Google once, then sends', async () => {
    const calls: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    });
    const notifier = createFcmNotifier(account, { fetch });
    const push = { token: 'x', title: 'T', body: 'B', data: { mint: MINT } };
    expect(await notifier.send(push)).toBe('sent');
    expect(await notifier.send(push)).toBe('sent');
    expect(calls.filter((url) => url.includes('oauth2'))).toHaveLength(1);
    expect(calls.filter((url) => url.includes('/projects/demo/messages:send'))).toHaveLength(2);
  });

  it('reports a dead token as gone', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('oauth2')
        ? new Response(JSON.stringify({ access_token: 't' }), { status: 200 })
        : new Response('{}', { status: 404 }),
    );
    const notifier = createFcmNotifier(account, { fetch });
    expect(await notifier.send({ token: 'x', title: '', body: '', data: {} })).toBe('gone');
  });

  it('rejects a service account that is not JSON', () => {
    expect(() => parseServiceAccount('nope')).toThrow(/service account JSON/);
    expect(parseServiceAccount(undefined)).toBeNull();
  });
});

describe('alert routes', () => {
  const app = () => buildApp(loadConfig({ APP_ENV: 'dev', ALERT_INTERVAL_SECONDS: '0' }));
  const body = {
    deviceToken: TOKEN,
    mint: MINT,
    symbol: 'JUP',
    kind: 'price_below',
    threshold: 0.5,
  };

  it("creates, lists and deletes a phone's own alerts", async () => {
    const server = app();
    const created = await server.inject({ method: 'POST', url: '/v1/alerts', payload: body });
    expect(created.statusCode).toBe(201);
    const { id } = created.json<{ id: string }>();
    expect(created.json()).not.toHaveProperty('deviceToken');

    const mine = await server.inject({ url: '/v1/alerts', headers: { 'x-device-token': TOKEN } });
    expect(mine.json()).toMatchObject({
      pushConfigured: false,
      alerts: [{ id, kind: 'price_below' }],
    });

    const other = await server.inject({
      url: '/v1/alerts',
      headers: { 'x-device-token': 'another-phone-token-bbbbbbbb' },
    });
    expect(other.json().alerts).toEqual([]);
    const stolen = await server.inject({
      method: 'DELETE',
      url: `/v1/alerts/${id}`,
      headers: { 'x-device-token': 'another-phone-token-bbbbbbbb' },
    });
    expect(stolen.statusCode).toBe(404);

    const removed = await server.inject({
      method: 'DELETE',
      url: `/v1/alerts/${id}`,
      headers: { 'x-device-token': TOKEN },
    });
    expect(removed.statusCode).toBe(204);
  });

  it('refuses a malformed alert', async () => {
    const server = app();
    for (const bad of [
      { ...body, threshold: -1 },
      { ...body, kind: 'moon' },
      { ...body, mint: 'x' },
    ]) {
      const reply = await server.inject({ method: 'POST', url: '/v1/alerts', payload: bad });
      expect(reply.statusCode).toBe(400);
    }
  });
});
