/** The Solana node could not answer. */
export class RpcError extends Error {
  constructor(
    readonly throttled: boolean,
    /** How long the node asked us to wait. */
    readonly retryAfterMs?: number,
  ) {
    super(throttled ? 'The Solana node is rate limiting us' : 'The Solana node could not be read');
  }
}

export function createRpc(url: string, doFetch: typeof fetch = fetch) {
  return async function rpc<T>(method: string, params: unknown[]): Promise<T> {
    let body: { result?: T; error?: { code?: number } };
    try {
      const response = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const seconds = Number(response.headers.get('retry-after'));
        throw new RpcError(response.status === 429, seconds > 0 ? seconds * 1000 : undefined);
      }
      body = (await response.json()) as typeof body;
    } catch (error) {
      throw error instanceof RpcError ? error : new RpcError(false);
    }
    if (body.result === undefined) throw new RpcError(body.error?.code === 429);
    return body.result;
  };
}

export type Rpc = ReturnType<typeof createRpc>;
