import {
  fromBaseUnits,
  isSolanaAddress,
  MAX_SLIPPAGE_BPS,
  QUOTE_SECONDS,
  SOL_DECIMALS,
  SOL_MINT,
  type SwapSubmitResponse,
  toBaseUnits,
  USDC_MINT,
} from '@wandapay/shared';
import {
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
} from '@solana/kit';

import type { Rpc } from '../wallet/rpc';
import { judge, type Simulation, SwapRefused, walletChanges } from './guard';

const BASE = 'https://api.jup.ag/swap/v2';

/** The caller asked for something that can't be quoted, in words fit for the user. */
export class SwapError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 422 | 502 | 503,
  ) {
    super(message);
  }
}

interface Order {
  transaction?: string | null;
  requestId?: string;
  inAmount?: string;
  outAmount?: string;
  otherAmountThreshold?: string;
  slippageBps?: number;
  priceImpactPct?: string;
  platformFee?: { feeBps?: number };
  feeBps?: number;
  inUsdValue?: number;
  outUsdValue?: number;
  expireAt?: string;
  errorCode?: number;
  errorMessage?: string;
  error?: string;
}

export interface SwapServiceOptions {
  rpc: Rpc;
  apiKey?: string;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
  now?: () => number;
}

export interface SwapQuote {
  requestId: string;
  transaction: string;
  inputMint: string;
  outputMint: string;
  spent: string;
  received: string;
  minimumReceive: string;
  networkCostSol: string;
  slippagePercent: number;
  priceImpactPercent: number | null;
  feePercent: number | null;
  expiresIn: number;
  payUsd: number | null;
  receiveUsd: number | null;
}

export interface QuoteInput {
  inputMint: string;
  outputMint: string;
  /** Whole units of the input coin, as typed. */
  amount: string;
  slippageBps: number;
  taker: string;
}

export function createSwapService(options: SwapServiceOptions) {
  const { rpc, apiKey } = options;
  const doFetch = options.fetch ?? fetch;
  const wait = options.wait ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const now = options.now ?? Date.now;
  const headers: Record<string, string> = apiKey ? { 'x-api-key': apiKey } : {};

  async function decimals(mint: string): Promise<number> {
    if (mint === SOL_MINT) return SOL_DECIMALS;
    if (mint === USDC_MINT) return 6;
    const supply = await rpc<{ value: { decimals: number } }>('getTokenSupply', [mint]);
    return supply.value.decimals;
  }

  /** Jupiter's free tier allows one call every two seconds, so a busy answer gets one retry. */
  async function order(query: URLSearchParams): Promise<Order> {
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await doFetch(`${BASE}/order?${query}`, {
          headers,
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        throw new SwapError('The swap service did not answer. Try again shortly.', 502);
      }
      if (response.status === 429) {
        if (attempt === 0) {
          await wait(2_100);
          continue;
        }
        throw new SwapError('The swap service is busy. Try again in a moment.', 503);
      }
      const body = (await response.json().catch(() => ({}))) as Order;
      if (!response.ok) {
        throw new SwapError(
          'No route was found for this swap. The token may be too thin to trade.',
          422,
        );
      }
      return body;
    }
  }

  async function simulate(transaction: string): Promise<Simulation> {
    const { value } = await rpc<{ value: Simulation }>('simulateTransaction', [
      transaction,
      {
        encoding: 'base64',
        sigVerify: false,
        replaceRecentBlockhash: true,
        commitment: 'confirmed',
      },
    ]);
    return value;
  }

  return {
    decimals,

    /** Prices a swap, builds its transaction and proves on the chain what it would do. */
    async quote(input: QuoteInput): Promise<SwapQuote> {
      const { inputMint, outputMint, taker } = input;
      if (!isSolanaAddress(taker)) throw new SwapError('That is not a wallet address', 400);
      if (inputMint === outputMint) throw new SwapError('Choose two different coins', 400);
      if (!(input.slippageBps >= 1 && input.slippageBps <= MAX_SLIPPAGE_BPS)) {
        throw new SwapError(`Slippage must be between 0.01% and ${MAX_SLIPPAGE_BPS / 100}%`, 400);
      }

      const inDecimals = await decimals(inputMint);
      const outDecimals = await decimals(outputMint);
      const inAmount = toBaseUnits(input.amount, inDecimals);
      if (!inAmount) throw new SwapError('Enter an amount above zero', 400);

      const found = await order(
        new URLSearchParams({
          inputMint,
          outputMint,
          amount: inAmount.toString(),
          taker,
          slippageBps: String(input.slippageBps),
        }),
      );

      if (found.transaction === '' && found.errorCode !== undefined) {
        throw new SwapError(
          found.errorCode === 2
            ? 'Not enough SOL left to pay the network fee'
            : 'Not enough balance for this swap',
          422,
        );
      }
      if (!found.transaction || !found.requestId || !found.outAmount) {
        throw new SwapError('The swap service sent no transaction. Try again.', 502);
      }

      const takerIndex = signerIndex(found.transaction, taker);
      let simulation: Simulation;
      try {
        simulation = await simulate(found.transaction);
      } catch {
        throw new SwapError('We could not test this swap on the chain. Try again shortly.', 503);
      }
      if (simulation.err) {
        throw new SwapError(
          'This swap would fail on the chain, so it was stopped before you could sign.',
          422,
        );
      }

      const outAmount = BigInt(found.outAmount);
      const minOut = BigInt(found.otherAmountThreshold ?? found.outAmount);
      let outcome;
      try {
        outcome = judge(walletChanges(simulation, taker, takerIndex), {
          inputMint,
          outputMint,
          inAmount,
          outAmount,
          minOut,
        });
      } catch (error) {
        if (error instanceof SwapRefused) throw new SwapError(error.message, 422);
        throw error;
      }

      const expireAt = Number(found.expireAt);
      const untilExpiry = Number.isFinite(expireAt)
        ? Math.floor(expireAt - now() / 1000)
        : Infinity;
      const impact = Number(found.priceImpactPct);
      const feeBps = found.platformFee?.feeBps ?? found.feeBps;
      return {
        requestId: found.requestId,
        transaction: found.transaction,
        inputMint,
        outputMint,
        spent: fromBaseUnits(inAmount, inDecimals),
        received: fromBaseUnits(outcome.received, outDecimals),
        minimumReceive: fromBaseUnits(minOut, outDecimals),
        networkCostSol: fromBaseUnits(outcome.networkCost, SOL_DECIMALS),
        slippagePercent: input.slippageBps / 100,
        priceImpactPercent: Number.isFinite(impact) ? Math.abs(impact) : null,
        feePercent: typeof feeBps === 'number' ? feeBps / 100 : null,
        expiresIn: Math.max(1, Math.min(QUOTE_SECONDS, untilExpiry)),
        payUsd: found.inUsdValue ?? null,
        receiveUsd: found.outUsdValue ?? null,
      };
    },

    /** Sends the wallet's signed transaction through Jupiter and reports what happened. */
    async submit(signedTransaction: string, requestId: string): Promise<SwapSubmitResponse> {
      let body: {
        status?: string;
        signature?: string;
        error?: string;
        totalInputAmount?: string;
        totalOutputAmount?: string;
        code?: number;
      };
      try {
        const response = await doFetch(`${BASE}/execute`, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ signedTransaction, requestId }),
          signal: AbortSignal.timeout(45_000),
        });
        body = (await response.json()) as typeof body;
      } catch {
        return {
          status: 'unknown',
          message:
            'We could not confirm whether the swap went through. Check your wallet before trying again.',
        };
      }
      if (body.status === 'Success') {
        return { status: 'success', signature: body.signature, message: 'Swap complete.' };
      }
      if (body.status === 'Failed') {
        return {
          status: 'failed',
          signature: body.signature,
          message: failureMessage(body.code),
        };
      }
      return {
        status: 'unknown',
        message:
          'We could not confirm whether the swap went through. Check your wallet before trying again.',
      };
    },
  };
}

export type SwapService = ReturnType<typeof createSwapService>;

/** Why Jupiter says a swap failed, in words for the user. Nothing is taken when it fails. */
function failureMessage(code: number | undefined): string {
  if (code === -1005 || code === -2003) {
    return 'The quote ran out before the swap landed. Nothing was taken. Try again.';
  }
  return 'The swap did not go through. Nothing was taken. Try again.';
}

/** Where the wallet sits among the transaction's signers. Refuses a transaction it doesn't sign. */
function signerIndex(transaction: string, taker: string): number {
  try {
    const bytes = getBase64Encoder().encode(transaction);
    const decoded = getTransactionDecoder().decode(bytes);
    const message = getCompiledTransactionMessageDecoder().decode(decoded.messageBytes);
    const index = message.staticAccounts.findIndex((address) => address === taker);
    if (index < 0 || index >= message.header.numSignerAccounts) throw new Error('not a signer');
    return index;
  } catch {
    throw new SwapError('The swap service built a transaction this wallet cannot sign.', 502);
  }
}
