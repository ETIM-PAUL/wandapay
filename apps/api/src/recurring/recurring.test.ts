import { describe, expect, it, vi } from 'vitest';

import type { Notifier } from '../alerts/push';
import { memoryCache } from '../cache';
import { createPlanStore, type StoredPlan } from './store';
import { createPlanWorker } from './worker';

const DAY = 86_400_000;
const plan = (change: Partial<StoredPlan> = {}): StoredPlan => ({
  id: 'p1',
  mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  symbol: 'JUP',
  amountUsd: 6.5,
  everyDays: 7,
  nextAt: 1000,
  createdAt: 1000,
  device: 'd',
  deviceToken: 'token-aaaaaaaaaaaaaaaaaaaaaa',
  ...change,
});
const notifier = (result: 'sent' | 'gone' | 'failed' = 'sent') => {
  const send = vi.fn().mockResolvedValue(result);
  return { configured: true, send } satisfies Notifier;
};

describe('recurring buy reminders', () => {
  it('reminds once when due and schedules the next one a week on', async () => {
    const store = createPlanStore(memoryCache());
    await store.add(plan());
    const push = notifier();
    const worker = createPlanWorker({ store, notifier: push, now: () => 2000 });
    expect(await worker.check()).toBe(1);
    expect(push.send.mock.calls[0]![0].data).toMatchObject({ kind: 'recurring', side: 'buy' });
    expect((await store.all())[0]!.nextAt).toBe(1000 + 7 * DAY);
    // Not due again until then.
    expect(await worker.check()).toBe(0);
  });
  it('skips missed reminders instead of piling them up', async () => {
    const store = createPlanStore(memoryCache());
    await store.add(plan());
    const worker = createPlanWorker({ store, notifier: notifier(), now: () => 1000 + 30 * DAY });
    await worker.check();
    expect((await store.all())[0]!.nextAt).toBe(1000 + 35 * DAY);
  });
  it('keeps the plan due when the push fails', async () => {
    const store = createPlanStore(memoryCache());
    await store.add(plan());
    const worker = createPlanWorker({ store, notifier: notifier('failed'), now: () => 2000 });
    expect(await worker.check()).toBe(0);
    expect((await store.all())[0]!.nextAt).toBe(1000);
  });
  it('drops plans of a phone that is gone', async () => {
    const store = createPlanStore(memoryCache());
    await store.add(plan());
    await createPlanWorker({ store, notifier: notifier('gone'), now: () => 2000 }).check();
    expect(await store.all()).toEqual([]);
  });
});
