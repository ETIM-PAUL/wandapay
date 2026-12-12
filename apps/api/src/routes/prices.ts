import { PRICE_ATTRIBUTION, type PricesResponse } from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { type PriceService, UnsupportedCurrencyError } from '../coingecko/prices';

const COIN_ID = /^[a-z0-9-]{1,100}$/;
const MAX_IDS = 50;

export function priceRoutes(app: FastifyInstance, prices: PriceService) {
  app.get<{ Querystring: { ids?: string } }>('/v1/prices', async (request, reply) => {
    const raw = typeof request.query.ids === 'string' ? request.query.ids : '';
    const ids = raw.split(',').filter(Boolean);
    if (ids.length === 0 || ids.length > MAX_IDS || !ids.every((id) => COIN_ID.test(id))) {
      return reply
        .code(400)
        .send({ error: `ids must be 1 to ${MAX_IDS} CoinGecko coin IDs, separated by commas` });
    }

    try {
      const response: PricesResponse = {
        currency: request.currency,
        prices: await prices.get(ids, request.currency),
        attribution: PRICE_ATTRIBUTION,
      };
      return response;
    } catch (error) {
      if (error instanceof UnsupportedCurrencyError) {
        return reply.code(422).send({ error: error.message });
      }
      if (error instanceof CoinGeckoError) {
        request.log.warn({ kind: error.kind }, error.message);
        return reply
          .code(error.kind === 'throttled' ? 503 : 502)
          .send({ error: 'Prices are unavailable right now. Try again shortly.' });
      }
      throw error;
    }
  });
}
