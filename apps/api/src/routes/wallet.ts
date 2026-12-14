import {
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  type WalletResponse,
  type WalletTradesResponse,
} from '@wandapay/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import { RpcError } from '../wallet/rpc';
import type { WalletService } from '../wallet/service';

type WalletRequest = FastifyRequest<{ Params: { address: string } }>;

export function walletRoutes(app: FastifyInstance, wallets: WalletService, prices: LocalPrices) {
  // `?pnl=0` skips the history, for callers such as the widget that only need balances.
  app.get<{ Params: { address: string }; Querystring: { pnl?: string } }>(
    '/v1/wallets/:address',
    (request, reply) =>
      answer(request, reply, prices, async (address, rate) => {
        const withPnl = request.query.pnl !== '0';
        const response: WalletResponse = {
          ...rate,
          address,
          ...(await wallets.portfolio(address, { withPnl })),
          attribution: PRICE_ATTRIBUTION,
        };
        return response;
      }),
  );

  app.get<{ Params: { address: string } }>('/v1/wallets/:address/trades', (request, reply) =>
    answer(request, reply, prices, async (address, rate) => {
      const response: WalletTradesResponse = {
        ...rate,
        address,
        ...(await wallets.trades(address)),
        attribution: PRICE_ATTRIBUTION,
      };
      return response;
    }),
  );
}

/** The checks and error answers both routes share. */
async function answer(
  request: WalletRequest,
  reply: FastifyReply,
  prices: LocalPrices,
  load: (address: string, rate: Awaited<ReturnType<LocalPrices['usdRate']>>) => Promise<object>,
) {
  const { address } = request.params;
  if (!isSolanaAddress(address)) {
    return reply.code(400).send({ error: 'That is not a Solana wallet address' });
  }
  try {
    const rate = await prices.usdRate(request.currency);
    return reply.send(await load(address, rate));
  } catch (error) {
    if (error instanceof UnsupportedCurrencyError) {
      return reply.code(422).send({ error: error.message });
    }
    if (error instanceof CoinGeckoError || error instanceof RpcError) {
      request.log.warn(error.message);
      const busy = error instanceof RpcError ? error.throttled : error.kind === 'throttled';
      return reply
        .code(busy ? 503 : 502)
        .send({ error: 'We could not read this wallet. Try again shortly.' });
    }
    throw error;
  }
}
