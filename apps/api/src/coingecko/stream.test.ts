import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer } from 'ws';

import { createPriceStream } from './stream';

let server: WebSocketServer | undefined;
let stream: ReturnType<typeof createPriceStream> | undefined;

afterEach(() => {
  stream?.close();
  server?.close();
});

/** Speaks the CGSimplePrice protocol as CoinGecko documents it. */
async function fakeCoinGecko() {
  server = new WebSocketServer({ port: 0 });
  await new Promise((resolve) => server!.once('listening', resolve));
  const seen = { keys: [] as unknown[], tokens: [] as string[], connections: 0 };
  server.on('connection', (socket, request) => {
    seen.connections += 1;
    seen.keys.push(request.headers['x-cg-pro-api-key']);
    socket.on('message', (raw) => {
      const message = JSON.parse(String(raw)) as { command: string; identifier: string };
      if (message.command === 'subscribe') {
        socket.send(
          JSON.stringify({ type: 'confirm_subscription', identifier: message.identifier }),
        );
        return;
      }
      const { data } = message as unknown as { data: string };
      seen.tokens.push(data);
      if (message.identifier.includes('Onchain')) {
        socket.send(JSON.stringify({ c: 'G1', n: 'solana', ta: 'Mint1', p: 0.5, pp: -2, t: 8 }));
        return;
      }
      socket.send(JSON.stringify({ c: 'C1', i: 'solana', vs: 'ngn', p: 79_000, pp: 1.5, t: 7 }));
      // Drop the first connection, as a CoinGecko deployment would.
      if (seen.connections === 1) socket.close();
    });
  });
  const { port } = server.address() as { port: number };
  return { url: `ws://127.0.0.1:${port}`, seen };
}

describe('price stream', () => {
  it('subscribes, passes prices on and comes back after a disconnect', async () => {
    const { url, seen } = await fakeCoinGecko();
    const onPrice = vi.fn();
    stream = createPriceStream({
      apiKey: 'test-key',
      url,
      onCoinPrice: onPrice,
      onTokenPrice: () => {},
      onError: () => {},
      minDelayMs: 5,
    });
    stream.followCoins(['solana'], 'NGN');

    await vi.waitFor(() => expect(seen.connections).toBe(2));
    await vi.waitFor(() => expect(onPrice).toHaveBeenCalledTimes(2));
    expect(onPrice).toHaveBeenCalledWith('solana', 'NGN', {
      price: 79_000,
      change24h: 1.5,
      updatedAt: 7,
    });
    expect(seen.keys).toEqual(['test-key', 'test-key']);
    expect(JSON.parse(seen.tokens[0]!)).toEqual({
      coin_id: ['solana'],
      vs_currencies: ['ngn'],
      action: 'set_tokens',
    });
  });

  it('follows unlisted tokens on the onchain channel', async () => {
    const { url, seen } = await fakeCoinGecko();
    const onTokenPrice = vi.fn();
    stream = createPriceStream({
      apiKey: 'test-key',
      url,
      onCoinPrice: () => {},
      onTokenPrice,
      onError: () => {},
      minDelayMs: 5,
    });
    stream.followTokens(['Mint1']);

    await vi.waitFor(() =>
      expect(onTokenPrice).toHaveBeenCalledWith('Mint1', {
        price: 0.5,
        change24h: -2,
        updatedAt: 8,
      }),
    );
    expect(JSON.parse(seen.tokens[0]!)).toEqual({
      'network_id:token_addresses': ['solana:Mint1'],
      action: 'set_tokens',
    });
  });
});
