import { parseTokenInput, PRICE_ATTRIBUTION, type ResolveResponse } from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { KeyRequiredError, type TokenResolver } from '../tokens/resolver';

/** Longer than any address, ticker or Solana Pay request we expect. */
const MAX_INPUT = 1024;

export function tokenRoutes(app: FastifyInstance, resolver: TokenResolver) {
  app.get<{ Querystring: { q?: string } }>('/v1/tokens/resolve', async (request, reply) => {
    const q = typeof request.query.q === 'string' ? request.query.q : '';
    const input = q.length <= MAX_INPUT ? parseTokenInput(q) : undefined;
    if (!input) {
      return reply
        .code(400)
        .send({ error: 'q must be a token address, ticker, CoinGecko ID or token QR code' });
    }

    try {
      const found = await resolver.resolve(input);
      if (!found) return reply.code(404).send({ error: 'No Solana token matches that' });
      const response: ResolveResponse = { ...found, attribution: PRICE_ATTRIBUTION };
      return response;
    } catch (error) {
      if (error instanceof KeyRequiredError) {
        return reply.code(503).send({ error: error.message });
      }
      if (error instanceof CoinGeckoError) {
        request.log.warn({ kind: error.kind }, error.message);
        return reply
          .code(error.kind === 'throttled' ? 503 : 502)
          .send({ error: 'Token lookup is unavailable right now. Try again shortly.' });
      }
      throw error;
    }
  });
}
