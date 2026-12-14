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
  return {
    async get<T>(path: string): Promise<T> {
      const response = await doFetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
        headers: { accept: 'application/json', [CURRENCY_HEADER]: currency },
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
        const reason = typeof body?.error === 'string' ? body.error : undefined;
        throw new ApiError(path, response.status, reason);
      }
      return (await response.json()) as T;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
