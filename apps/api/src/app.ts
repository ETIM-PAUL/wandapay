import {
  CURRENCY_HEADER,
  DEFAULT_CURRENCY,
  type HealthResponse,
  normalizeCurrencyCode,
} from '@wandapay/shared';
import Fastify from 'fastify';

import type { Config } from './config';

declare module 'fastify' {
  interface FastifyRequest {
    /** The user's display currency, from the app's currency header. */
    currency: string;
  }
}

export function buildApp(config: Config, options: { logger?: boolean } = {}) {
  const app = Fastify({ logger: options.logger ?? false });

  app.decorateRequest('currency', DEFAULT_CURRENCY);
  app.addHook('onRequest', async (request, reply) => {
    const header = request.headers[CURRENCY_HEADER];
    if (header === undefined) return;
    const currency = normalizeCurrencyCode(header);
    if (!currency) {
      return reply
        .code(400)
        .send({ error: `${CURRENCY_HEADER} must be a 3-letter currency code such as NGN` });
    }
    request.currency = currency;
  });

  app.get('/health', (): HealthResponse => ({
    status: 'ok',
    env: config.env,
    cluster: config.cluster,
    version: config.version,
  }));

  return app;
}
