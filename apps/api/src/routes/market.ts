import {
  CHART_RANGES,
  type ChartRange,
  type ChartResponse,
  isSolanaAddress,
  type MarketResponse,
  PRICE_ATTRIBUTION,
} from '@wandapay/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { MarketService } from '../market/service';
import type { LocalPrices } from '../pricing/local-price';
import { KeyRequiredError } from '../tokens/resolver';

export function marketRoutes(app: FastifyInstance, market: MarketService, prices: LocalPrices) {
  app.get<{ Params: { mint: string } }>('/v1/tokens/:mint/market', (request, reply) =>
    answer(request, reply, async (mint) => {
      const summary = await market.summary(mint);
      if (!summary) return undefined;
      const rate = await prices.usdRate(request.currency);
      const response: MarketResponse = { ...rate, summary, attribution: PRICE_ATTRIBUTION };
      return response;
    }),
  );

  app.get<{ Params: { mint: string }; Querystring: { range?: string } }>(
    '/v1/tokens/:mint/chart',
    (request, reply) => {
      const range = (request.query.range ?? '1D') as ChartRange;
      if (!CHART_RANGES.includes(range)) {
        return reply.code(400).send({ error: `range must be one of ${CHART_RANGES.join(', ')}` });
      }
      return answer(request, reply, async (mint) => {
        const candles = await market.chart(mint, range);
        if (!candles) return undefined;
        const rate = await prices.usdRate(request.currency);
        const response: ChartResponse = {
          ...rate,
          mint,
          range,
          candles,
          attribution: PRICE_ATTRIBUTION,
        };
        return response;
      });
    },
  );
}

/** The checks and error answers both routes share. */
async function answer(
  request: FastifyRequest<{ Params: { mint: string } }>,
  reply: FastifyReply,
  load: (mint: string) => Promise<object | undefined>,
) {
  const { mint } = request.params;
  if (!isSolanaAddress(mint)) {
    return reply.code(400).send({ error: 'That is not a Solana token address' });
  }
  try {
    const found = await load(mint);
    if (!found) return reply.code(404).send({ error: 'No trading pools found for this token' });
    return reply.send(found);
  } catch (error) {
    if (error instanceof KeyRequiredError) {
      return reply.code(503).send({ error: 'Market data needs a CoinGecko API key' });
    }
    if (error instanceof UnsupportedCurrencyError) {
      return reply.code(422).send({ error: error.message });
    }
    if (error instanceof CoinGeckoError) {
      request.log.warn({ kind: error.kind }, error.message);
      return reply
        .code(error.kind === 'throttled' ? 503 : 502)
        .send({ error: 'Market data is unavailable right now. Try again shortly.' });
    }
    throw error;
  }
}
