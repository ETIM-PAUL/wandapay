import {
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  REWIND_PERIODS,
  type RewindPeriod,
  type RewindResponse,
} from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import type { RewindDevices } from '../rewind/worker';
import type { RewindService } from '../rewind/service';
import { RpcError } from '../wallet/rpc';

export function rewindRoutes(
  app: FastifyInstance,
  rewind: RewindService,
  devices: RewindDevices,
  prices: LocalPrices,
) {
  app.get<{ Params: { address: string }; Querystring: { period?: string } }>(
    '/v1/wallets/:address/rewind',
    async (request, reply) => {
      const { address } = request.params;
      const period = (request.query.period ?? 'week') as RewindPeriod;
      if (!isSolanaAddress(address) || !REWIND_PERIODS.includes(period)) {
        return reply.code(400).send({ error: 'Give a wallet address and period=week or year' });
      }
      try {
        const rate = await prices.usdRate(request.currency);
        const response: RewindResponse = {
          ...rate,
          address,
          ...(await rewind.rewind(address, period)),
          attribution: PRICE_ATTRIBUTION,
        };
        return response;
      } catch (error) {
        if (error instanceof UnsupportedCurrencyError) {
          return reply.code(422).send({ error: error.message });
        }
        if (error instanceof CoinGeckoError || error instanceof RpcError) {
          request.log.warn(error.message);
          const busy = error instanceof RpcError ? error.throttled : error.kind === 'throttled';
          return reply
            .code(busy ? 503 : 502)
            .send({ error: 'We could not build your Rewind. Try again shortly.' });
        }
        throw error;
      }
    },
  );

  app.post<{ Body: { deviceToken?: string; wallet?: string } }>(
    '/v1/moments/register',
    async (request, reply) => {
      const { deviceToken, wallet } = request.body ?? {};
      if (
        typeof deviceToken !== 'string' ||
        deviceToken.length < 20 ||
        deviceToken.length > 4096 ||
        typeof wallet !== 'string' ||
        !isSolanaAddress(wallet)
      ) {
        return reply.code(400).send({ error: 'That registration is not valid' });
      }
      await devices.register(deviceToken, wallet);
      return reply.code(204).send();
    },
  );
}
