import { CURRENCY_HEADER } from '@wandapay/shared';
import { describe, expect, it, vi } from 'vitest';

import { ApiError, createApiClient } from './api-client';

function fakeFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

describe('API client', () => {
  it('sends the display currency on every call', async () => {
    const doFetch = fakeFetch(200, { status: 'ok' });
    const api = createApiClient({
      baseUrl: 'https://api.example/',
      currency: 'NGN',
      fetch: doFetch,
    });

    await expect(api.get('/health')).resolves.toEqual({ status: 'ok' });

    const [url, init] = doFetch.mock.calls[0]!;
    expect(url).toBe('https://api.example/health');
    expect((init?.headers as Record<string, string>)[CURRENCY_HEADER]).toBe('NGN');
  });

  it('turns an error status into an ApiError', async () => {
    const api = createApiClient({
      baseUrl: 'https://api.example',
      currency: 'USD',
      fetch: fakeFetch(502, {}),
    });

    await expect(api.get('/health')).rejects.toBeInstanceOf(ApiError);
  });
});
