import { isSolanaAddress, PRICE_ATTRIBUTION, type PricesResponse } from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';

const COIN_ID = /^[a-z0-9-]{1,100}$/;
const MAX_PRICES = 50;

export function priceRoutes(app: FastifyInstance, prices: LocalPrices) {
  app.get<{ Querystring: { ids?: string; mints?: string } }>(
    '/v1/prices',
    async (request, reply) => {
      const list = (value: unknown) =>
        typeof value === 'string' ? value.split(',').filter(Boolean) : [];
      const ids = list(request.query.ids);
      const mints = list(request.query.mints);
      const count = ids.length + mints.length;
      if (
        count === 0 ||
        count > MAX_PRICES ||
        !ids.every((id) => COIN_ID.test(id)) ||
        !mints.every(isSolanaAddress)
      ) {
        return reply.code(400).send({
          error: `Ask for 1 to ${MAX_PRICES} prices: ids (CoinGecko coin IDs) or mints (token addresses), separated by commas`,
        });
      }

      try {
        const response: PricesResponse = {
          currency: request.currency,
          prices: await prices.get({ ids, mints }, request.currency),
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
    },
  );
}
