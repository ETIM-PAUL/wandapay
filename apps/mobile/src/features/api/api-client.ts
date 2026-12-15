import { CURRENCY_HEADER } from '@wandapay/shared';

export interface ApiClientOptions {
  baseUrl: string;
  /** The user's display currency, sent on every call. */
  currency: string;
  fetch?: typeof fetch;
}

export class ApiError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
    /** The API's own explanation, written to be shown to the user. */
    readonly reason?: string,
  ) {
    super(`The Wandapay API answered ${status} for ${path}`);
  }
}

export function createApiClient({ baseUrl, currency, fetch: doFetch = fetch }: ApiClientOptions) {
  async function send<T>(path: string, body?: unknown): Promise<T> {
    const response = await doFetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        accept: 'application/json',
        [CURRENCY_HEADER]: currency,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
    });
    if (!response.ok) {
      const failure = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const reason = typeof failure?.error === 'string' ? failure.error : undefined;
      throw new ApiError(path, response.status, reason);
    }
    return (await response.json()) as T;
  }

  return {
    get: <T>(path: string) => send<T>(path),
    post: <T>(path: string, body: unknown) => send<T>(path, body),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
