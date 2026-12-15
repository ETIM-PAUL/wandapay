import {
  type ActionGetResponse,
  type ActionPostRequest,
  type ActionPostResponse,
  DEFAULT_SLIPPAGE_BPS,
  isSolanaAddress,
  parsePayRequest,
  SOL_MINT,
  USDC_MINT,
} from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import type { PayService } from '../pay/service';
import type { Verdict } from '../safety/verdict';
import { SwapError, type SwapService } from '../swap/service';
import { RpcError } from '../wallet/rpc';

/** What a Blink client needs to call us from a web page. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding',
  'access-control-expose-headers': 'X-Action-Version, X-Blockchain-Ids',
  'x-action-version': '2.4',
  'x-blockchain-ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
};

/** The most a shared buy link can ask for, so a stray link cannot be a large swap. */
const MAX_BUY_SOL = 10;

const fail = (message: string): ActionGetResponse => ({
  type: 'action',
  icon: '',
  title: 'Wandapay',
  description: message,
  label: 'Unavailable',
  disabled: true,
  error: { message },
});

export function actionRoutes(
  app: FastifyInstance,
  swaps: SwapService,
  pay: PayService,
  checkSafety: Verdict,
  publicUrl: string,
) {
  const icon = `${publicUrl}/v1/actions/icon.svg`;
  // Every Actions response, including errors, carries the headers a Blink page needs.
  app.addHook('onSend', async (request, reply) => {
    if (request.url.startsWith('/v1/actions') || request.url.startsWith('/actions.json')) {
      for (const [name, value] of Object.entries(CORS)) reply.header(name, value);
    }
  });
  app.options('/v1/actions/*', async (_request, reply) => reply.code(204).send());

  app.get('/v1/actions/icon.svg', async (_request, reply) =>
    reply
      .type('image/svg+xml')
      .send(
        '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" rx="48" fill="#0b0d12"/><text x="128" y="170" font-family="sans-serif" font-size="140" font-weight="800" text-anchor="middle" fill="#c8ff3d">W</text></svg>',
      ),
  );

  // Lets Blink clients know which of our links are actions.
  app.get('/actions.json', async () => ({
    rules: [{ pathPattern: '/v1/actions/**', apiPath: '/v1/actions/**' }],
  }));

  app.get<{ Querystring: { request?: string } }>('/v1/actions/pay', async (request, reply) => {
    const parsed = parsePayRequest(request.query.request ?? '');
    if (!parsed) return reply.code(400).send(fail('That payment request is not valid'));
    const owed = Number(await pay.owed(parsed).catch(() => 0n)) / 1e6;
    const response: ActionGetResponse = {
      type: 'action',
      icon,
      title: parsed.label ?? 'Pay with Wandapay',
      description:
        `${parsed.message ? `${parsed.message}. ` : ''}` +
        (owed > 0 ? `Pays ${owed.toFixed(2)} USDC.` : 'Pays a shop in USDC.') +
        ' Your wallet shows the transfer before you sign.',
      label: owed > 0 ? `Pay ${owed.toFixed(2)} USDC` : 'Pay',
    };
    return response;
  });

  app.post<{ Querystring: { request?: string }; Body: ActionPostRequest }>(
    '/v1/actions/pay',
    async (request, reply) => {
      const parsed = parsePayRequest(request.query.request ?? '');
      const account = request.body?.account ?? '';
      if (!parsed || !isSolanaAddress(account)) {
        return reply.code(400).send({ message: 'That payment request is not valid' });
      }
      try {
        // Paid in USDC, so there is no swap: the link's exact amount goes straight to the shop.
        const quote = await pay.quote({
          request: parsed,
          payWith: USDC_MINT,
          taker: account,
          slippageBps: DEFAULT_SLIPPAGE_BPS,
        });
        const response: ActionPostResponse = {
          type: 'transaction',
          transaction: quote.transaction,
          message: `Pay ${quote.merchantReceives} USDC`,
        };
        return response;
      } catch (error) {
        if (error instanceof SwapError)
          return reply.code(error.status).send({ message: error.message });
        if (error instanceof RpcError) {
          return reply.code(503).send({ message: 'We could not reach the Solana network.' });
        }
        throw error;
      }
    },
  );

  app.get<{ Querystring: { mint?: string; amount?: string } }>(
    '/v1/actions/buy',
    async (request, reply) => {
      const { mint = '', amount = '0.1' } = request.query;
      if (!isSolanaAddress(mint)) return reply.code(400).send(fail('That is not a token address'));
      const response: ActionGetResponse = {
        type: 'action',
        icon,
        title: 'Buy with Wandapay',
        description:
          'Swap SOL for this token. Wandapay checks the token first and only offers tokens that pass. Your wallet shows the swap before you sign. A guide, not financial advice.',
        label: 'Buy',
        links: {
          actions: ['0.05', '0.1', '0.5'].map((sol) => ({
            label: `${sol} SOL`,
            href: `${publicUrl}/v1/actions/buy?mint=${mint}&amount=${sol}`,
          })),
        },
      };
      void amount;
      return response;
    },
  );

  app.post<{ Querystring: { mint?: string; amount?: string }; Body: ActionPostRequest }>(
    '/v1/actions/buy',
    async (request, reply) => {
      const { mint = '', amount = '' } = request.query;
      const account = request.body?.account ?? '';
      const sol = Number(amount);
      if (!isSolanaAddress(mint) || !isSolanaAddress(account) || !(sol > 0 && sol <= MAX_BUY_SOL)) {
        return reply.code(400).send({ message: 'That buy link is not valid' });
      }
      try {
        // A Blink has no screen to acknowledge a warning, so only tokens that pass are offered.
        if (mint !== SOL_MINT && mint !== USDC_MINT) {
          const verdict = await checkSafety(mint, 'USD');
          if (verdict?.verdict !== 'safe') {
            return reply.code(422).send({
              message: 'Wandapay only opens buy links for tokens that pass its safety check.',
            });
          }
        }
        const quote = await swaps.quote({
          inputMint: SOL_MINT,
          outputMint: mint,
          amount: String(sol),
          slippageBps: DEFAULT_SLIPPAGE_BPS,
          taker: account,
        });
        const response: ActionPostResponse = {
          type: 'transaction',
          transaction: quote.transaction,
          message: `Swap ${quote.spent} SOL for at least ${quote.minimumReceive}`,
        };
        return response;
      } catch (error) {
        if (error instanceof SwapError)
          return reply.code(error.status).send({ message: error.message });
        if (error instanceof RpcError) {
          return reply.code(503).send({ message: 'We could not reach the Solana network.' });
        }
        throw error;
      }
    },
  );
}
