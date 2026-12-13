import {
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  SAFETY_DISCLAIMER,
  type SafetyResponse,
} from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import { assess } from '../safety/assess';
import { NotATokenError } from '../safety/chain';
import { moneyWriter } from '../safety/money';
import { describeSwap, type SafetyService } from '../safety/service';
import { KeyRequiredError } from '../tokens/resolver';

/** The swap test size when the caller doesn't say: a typical small purchase. */
const DEFAULT_USD = 100;

export function safetyRoutes(app: FastifyInstance, safety: SafetyService, prices: LocalPrices) {
  app.get<{ Params: { mint: string }; Querystring: { usd?: string } }>(
    '/v1/tokens/:mint/safety',
    async (request, reply) => {
      const { mint } = request.params;
      const usd = Number(request.query.usd ?? DEFAULT_USD);
      if (!isSolanaAddress(mint) || !(usd >= 1 && usd <= 100_000)) {
        return reply
          .code(400)
          .send({ error: 'Give a Solana token address, and usd between 1 and 100000' });
      }

      try {
        const facts = await safety.facts(mint, Math.round(usd));
        const rate = await prices.usdRate(request.currency);
        const response: SafetyResponse = {
          mint,
          ...assess(facts, moneyWriter(rate)),
          swap: describeSwap(facts.swap, Math.round(usd)),
          disclaimer: SAFETY_DISCLAIMER,
          attribution: PRICE_ATTRIBUTION,
        };
        return response;
      } catch (error) {
        if (error instanceof NotATokenError) {
          return reply.code(404).send({ error: error.message });
        }
        if (error instanceof KeyRequiredError) {
          return reply.code(503).send({ error: 'Safety checks need a CoinGecko API key' });
        }
        if (error instanceof UnsupportedCurrencyError) {
          return reply.code(422).send({ error: error.message });
        }
        if (error instanceof CoinGeckoError) {
          request.log.warn({ kind: error.kind }, error.message);
          return reply
            .code(error.kind === 'throttled' ? 503 : 502)
            .send({ error: 'We could not check this token. Try again shortly.' });
        }
        throw error;
      }
    },
  );
}
