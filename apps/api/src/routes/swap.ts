import {
  DEFAULT_SLIPPAGE_BPS,
  isSolanaAddress,
  PRICE_ATTRIBUTION,
  SAFETY_DISCLAIMER,
  type SafetyResponse,
  SOL_MINT,
  SWAP_WITH,
  type SwapQuoteRequest,
  type SwapQuoteResponse,
  type SwapSubmitRequest,
  USDC_MINT,
} from '@wandapay/shared';
import type { FastifyInstance } from 'fastify';

import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import { assess } from '../safety/assess';
import { moneyWriter } from '../safety/money';
import { describeSwap, type SafetyService } from '../safety/service';
import { RpcError } from '../wallet/rpc';
import { SwapError, type SwapService } from '../swap/service';

/** The size the safety test uses, the same as on the token page, so its answer is shared. */
const SAFETY_USD = 100;

const COIN: Record<(typeof SWAP_WITH)[number], string> = { SOL: SOL_MINT, USDC: USDC_MINT };

export function swapRoutes(
  app: FastifyInstance,
  swaps: SwapService,
  safety: SafetyService,
  prices: LocalPrices,
) {
  app.post<{ Body: SwapQuoteRequest }>('/v1/swap/quote', async (request, reply) => {
    const body = request.body ?? ({} as Partial<SwapQuoteRequest>);
    const coin = COIN[body.with as keyof typeof COIN];
    if (
      !isSolanaAddress(body.mint) ||
      !isSolanaAddress(body.taker) ||
      !coin ||
      (body.side !== 'buy' && body.side !== 'sell') ||
      typeof body.amount !== 'string'
    ) {
      return reply.code(400).send({ error: 'That swap request is not valid' });
    }
    const [inputMint, outputMint] = body.side === 'buy' ? [coin, body.mint] : [body.mint, coin];

    try {
      // The safety check comes first, and runs on every swap of this token.
      const verdict = await checkSafety(body.mint, request.currency);
      const quote = await swaps.quote({
        inputMint,
        outputMint,
        amount: body.amount,
        slippageBps: body.slippageBps ?? DEFAULT_SLIPPAGE_BPS,
        taker: body.taker,
      });
      const rate = await prices.usdRate(request.currency);
      const response: SwapQuoteResponse = {
        mint: body.mint,
        side: body.side,
        requestId: quote.requestId,
        transaction: quote.transaction,
        pay: { mint: inputMint, amount: quote.spent, usd: quote.payUsd },
        receive: { mint: outputMint, amount: quote.received, usd: quote.receiveUsd },
        minimumReceive: quote.minimumReceive,
        networkCostSol: quote.networkCostSol,
        slippagePercent: quote.slippagePercent,
        priceImpactPercent: quote.priceImpactPercent,
        feePercent: quote.feePercent,
        expiresIn: quote.expiresIn,
        safety: verdict,
        currency: rate.currency,
        rate: rate.rate,
        approximate: rate.approximate,
        attribution: PRICE_ATTRIBUTION,
      };
      return response;
    } catch (error) {
      if (error instanceof SwapError)
        return reply.code(error.status).send({ error: error.message });
      if (error instanceof UnsupportedCurrencyError) {
        return reply.code(422).send({ error: error.message });
      }
      if (error instanceof RpcError) {
        request.log.warn(error.message);
        return reply
          .code(error.throttled ? 503 : 502)
          .send({ error: 'We could not reach the Solana network. Try again shortly.' });
      }
      throw error;
    }
  });

  app.post<{ Body: SwapSubmitRequest }>('/v1/swap/submit', async (request, reply) => {
    const { signedTransaction, requestId } = request.body ?? ({} as Partial<SwapSubmitRequest>);
    if (typeof signedTransaction !== 'string' || typeof requestId !== 'string') {
      return reply.code(400).send({ error: 'That swap request is not valid' });
    }
    return swaps.submit(signedTransaction, requestId);
  });

  /** Null when the token can't be checked right now; the app then warns before signing. */
  async function checkSafety(mint: string, currency: string): Promise<SafetyResponse | null> {
    // SOL and USDC are the coins everything is priced in, and need no warning.
    if (mint === SOL_MINT || mint === USDC_MINT) return null;
    try {
      const facts = await safety.facts(mint, SAFETY_USD);
      const rate = await prices.usdRate(currency);
      return {
        mint,
        ...assess(facts, moneyWriter(rate)),
        swap: describeSwap(facts.swap, SAFETY_USD),
        disclaimer: SAFETY_DISCLAIMER,
        attribution: PRICE_ATTRIBUTION,
      };
    } catch (error) {
      if (error instanceof UnsupportedCurrencyError) throw error;
      return null;
    }
  }
}
