import { PRICE_ATTRIBUTION, type RwaResponse } from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import type { RwaService } from '../rwa/service';

export function rwaRoutes(app: FastifyInstance, rwa: RwaService, prices: LocalPrices) {
  app.get('/v1/rwa', async (request, reply) => {
    try {
      const rate = await prices.usdRate(request.currency);
      const response: RwaResponse = {
        ...rate,
        ...(await rwa.list()),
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
          .send({ error: 'Stocks and assets are unavailable right now. Try again shortly.' });
      }
      throw error;
    }
  });
}
