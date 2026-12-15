import {
  DEFAULT_SLIPPAGE_BPS,
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  type PayOptionsResponse,
  type PayQuoteRequest,
  type PayQuoteResponse,
  type PaySubmitRequest,
  parsePayRequest,
  STABLECOINS,
} from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { MarketService } from '../market/service';
import { rankOptions } from '../pay/options';
import type { PayService } from '../pay/service';
import type { LocalPrices } from '../pricing/local-price';
import type { Verdict } from '../safety/verdict';
import { SwapError } from '../swap/service';
import { RpcError } from '../wallet/rpc';
import type { WalletService } from '../wallet/service';

export function payRoutes(
  app: FastifyInstance,
  pay: PayService,
  checkSafety: Verdict,
  wallets: WalletService,
  market: MarketService,
  prices: LocalPrices,
  onPaid: (signature: string) => void = () => undefined,
) {
  function fail(error: unknown, request: { log: { warn: (message: string) => void } }) {
    if (error instanceof SwapError) return { code: error.status, error: error.message };
    if (error instanceof UnsupportedCurrencyError) return { code: 422, error: error.message };
    if (error instanceof RpcError) {
      request.log.warn(error.message);
      return {
        code: error.throttled ? 503 : 502,
        error: 'We could not reach the Solana network. Try again shortly.',
      };
    }
    return null;
  }

  app.get<{ Querystring: { request?: string; taker?: string } }>(
    '/v1/pay/options',
    async (request, reply) => {
      const parsed = parsePayRequest(request.query.request ?? '');
      const taker = request.query.taker ?? '';
      if (!parsed || !isSolanaAddress(taker)) {
        return reply.code(400).send({ error: 'That payment request is not valid' });
      }
      try {
        const usd = Number(await pay.owed(parsed)) / 1e6;
        const portfolio = await wallets.portfolio(taker, { withPnl: false });
        // Only tokens that could cover the bill are worth a liquidity lookup.
        const candidates = portfolio.holdings
          .filter(
            (holding) =>
              !STABLECOINS.has(holding.mint) &&
              holding.mint !== 'So11111111111111111111111111111111111111112' &&
              (holding.valueUsd ?? 0) >= usd * 1.03,
          )
          .slice(0, 8);
        const liquidity = new Map<string, number | null>();
        await Promise.all(
          candidates.map(async (holding) => {
            liquidity.set(
              holding.mint,
              (await market.summary(holding.mint).catch(() => null))?.liquidityUsd ?? null,
            );
          }),
        );
        const options = rankOptions(portfolio.holdings, usd, (mint) => liquidity.get(mint) ?? null);
        const rate = await prices.usdRate(request.currency);
        const response: PayOptionsResponse = {
          options,
          suggested: options[0]?.mint ?? null,
          currency: rate.currency,
          rate: rate.rate,
          approximate: rate.approximate,
          attribution: PRICE_ATTRIBUTION,
        };
        return response;
      } catch (error) {
        const known = fail(error, request);
        if (known) return reply.code(known.code).send({ error: known.error });
        request.log.warn(error instanceof Error ? error.message : 'pay options');
        return reply.code(502).send({ error: 'We could not read this wallet. Try again shortly.' });
      }
    },
  );

  app.post<{ Body: PayQuoteRequest }>('/v1/pay/quote', async (request, reply) => {
    const body = request.body ?? ({} as Partial<PayQuoteRequest>);
    const parsed = typeof body.request === 'string' ? parsePayRequest(body.request) : undefined;
    if (!parsed || !isSolanaAddress(body.payWith ?? '') || !isSolanaAddress(body.taker ?? '')) {
      return reply.code(400).send({ error: 'That payment request is not valid' });
    }
    try {
      // The safety check runs first, as it does for every swap.
      const verdict = await checkSafety(body.payWith!, request.currency);
      const quote = await pay.quote({
        request: parsed,
        payWith: body.payWith!,
        taker: body.taker!,
        slippageBps: body.slippageBps ?? DEFAULT_SLIPPAGE_BPS,
      });
      const rate = await prices.usdRate(request.currency);
      const response: PayQuoteResponse = {
        transaction: quote.transaction,
        pay: { mint: quote.payMint, amount: quote.payAmount, usd: quote.payUsd },
        merchantReceives: quote.merchantReceives,
        changeUsdc: quote.changeUsdc,
        recipient: parsed.recipient,
        label: parsed.label ?? null,
        message: parsed.message ?? null,
        fiat: parsed.fiat ?? null,
        networkCostSol: quote.networkCostSol,
        slippagePercent: quote.slippagePercent,
        expiresIn: quote.expiresIn,
        safety: verdict,
        currency: rate.currency,
        rate: rate.rate,
        approximate: rate.approximate,
        attribution: PRICE_ATTRIBUTION,
      };
      return response;
    } catch (error) {
      const known = fail(error, request);
      if (known) return reply.code(known.code).send({ error: known.error });
      throw error;
    }
  });

  app.post<{ Body: PaySubmitRequest }>('/v1/pay/submit', async (request, reply) => {
    const { signedTransaction } = request.body ?? ({} as Partial<PaySubmitRequest>);
    if (typeof signedTransaction !== 'string' || signedTransaction.length > 4_000) {
      return reply.code(400).send({ error: 'That payment is not valid' });
    }
    const result = await pay.submit(signedTransaction);
    if (result.status === 'success' && result.signature) onPaid(result.signature);
    return result;
  });
}
