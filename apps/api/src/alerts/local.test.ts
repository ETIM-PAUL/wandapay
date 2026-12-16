import { LOCAL_TOKEN_PREFIX } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { skipLocalDevices } from './push';

describe('phones without a push service', () => {
  it('are not sent to, while other phones still are', async () => {
    const send = vi.fn(async () => 'sent' as const);
    const notifier = skipLocalDevices({ configured: true, send });
    const push = { title: 't', body: 'b', data: {} };

    expect(await notifier.send({ ...push, token: `${LOCAL_TOKEN_PREFIX}abc` })).toBe('sent');
    expect(send).not.toHaveBeenCalled();
    await notifier.send({ ...push, token: 'a-real-firebase-token' });
    expect(send).toHaveBeenCalledOnce();
  });
});
