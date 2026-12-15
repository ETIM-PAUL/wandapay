import { isSolanaAddress } from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { PerksUnavailable, type PerksService } from '../perks/service';

export function perksRoutes(app: FastifyInstance, perks: PerksService) {
  app.get<{ Params: { address: string } }>('/v1/perks/:address', async (request, reply) => {
    if (!isSolanaAddress(request.params.address)) {
      return reply.code(400).send({ error: 'That is not a wallet address' });
    }
    try {
      return await perks.forWallet(request.params.address);
    } catch (error) {
      if (error instanceof PerksUnavailable) {
        return reply
          .code(503)
          .send({ error: 'We could not check for a Genesis Token. Try again.' });
      }
      throw error;
    }
  });
}
