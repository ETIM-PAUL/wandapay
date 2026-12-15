import {
  fromBaseUnits,
  isSolanaAddress,
  MAX_SLIPPAGE_BPS,
  PAY_QUOTE_SECONDS,
  type PayRequest,
  SOL_DECIMALS,
  type SwapSubmitResponse,
  toBaseUnits,
  USDC_MINT,
} from '@wandapay/shared';
import {
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  type Instruction,
} from '@solana/kit';

import type { Rpc } from '../wallet/rpc';
import { gainedBy, judgePay, type Simulation, SwapRefused, walletChanges } from '../swap/guard';
import { SwapError } from '../swap/service';
import type { IssuedLedger } from './issued';
import {
  buildTransaction,
  createUsdcAccount,
  fromJupiter,
  type JupiterInstruction,
  setComputeUnitLimit,
  transferUsdc,
} from './instructions';

const BASE = 'https://api.jup.ag/swap/v2';
/** The largest single payment, in USDC. Bigger ones should not come from a scan. */
export const MAX_PAY_USDC = 2_000n * 1_000_000n;
const USDC_DECIMALS = 6;

interface Build {
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  computeBudgetInstructions: JupiterInstruction[];
  setupInstructions: JupiterInstruction[];
  swapInstruction: JupiterInstruction;
  cleanupInstruction: JupiterInstruction | null;
  otherInstructions: JupiterInstruction[];
  addressesByLookupTableAddress: Record<string, string[]> | null;
  blockhashWithMetadata: { blockhash: number[]; lastValidBlockHeight: number };
}

export interface PayServiceOptions {
  /** Remembers the payments built here, so only those can be sent. Always set in the app. */
  issued?: IssuedLedger;
  rpc: Rpc;
  apiKey?: string;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
  /** Dollar price of a token, or null when there is none. */
  usdPrice: (mint: string) => Promise<number | null>;
  /** Whole units of a token per smallest unit, as a count of decimals. */
  decimals: (mint: string) => Promise<number>;
  /** Dollars in an amount of a fiat currency, or null when the currency is unknown. */
  fiatToUsd: (currency: string, amount: number) => Promise<number | null>;
}

export interface PayQuote {
  transaction: string;
  payMint: string;
  payAmount: string;
  payUsd: number | null;
  merchantReceives: string;
  changeUsdc: string;
  networkCostSol: string;
  slippagePercent: number;
  expiresIn: number;
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes: number[]): string {
  const digits: number[] = [];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i]! * 256;
      digits[i] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let leading = '';
  for (const byte of bytes) {
    if (byte !== 0) break;
    leading += '1';
  }
  return (
    leading +
    digits
      .reverse()
      .map((digit) => BASE58[digit])
      .join('')
  );
}

export function createPayService(options: PayServiceOptions) {
  const { rpc, apiKey, usdPrice, decimals, fiatToUsd } = options;
  const doFetch = options.fetch ?? fetch;
  const wait = options.wait ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const headers: Record<string, string> = apiKey ? { 'x-api-key': apiKey } : {};

  /** Jupiter's free tier is one call every two seconds, so a busy answer gets one retry. */
  async function build(
    inputMint: string,
    amount: bigint,
    taker: string,
    slippageBps: number,
  ): Promise<Build> {
    const query = new URLSearchParams({
      inputMint,
      outputMint: USDC_MINT,
      amount: amount.toString(),
      taker,
      slippageBps: String(slippageBps),
    });
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await doFetch(`${BASE}/build?${query}`, {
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
      if (!response.ok) {
        throw new SwapError('No route was found to pay with this token.', 422);
      }
      return (await response.json()) as Build;
    }
  }

  async function simulate(transaction: string): Promise<Simulation & { unitsConsumed?: number }> {
    const { value } = await rpc<{ value: Simulation & { unitsConsumed?: number } }>(
      'simulateTransaction',
      [
        transaction,
        {
          encoding: 'base64',
          sigVerify: false,
          replaceRecentBlockhash: true,
          commitment: 'confirmed',
        },
      ],
    );
    return value;
  }

  /** What the shop is owed in USDC, in smallest units. */
  async function owed(request: PayRequest): Promise<bigint> {
    if (request.fiat) {
      const usd = await fiatToUsd(request.fiat.currency, request.fiat.amount);
      if (usd === null || !(usd > 0)) {
        throw new SwapError(`We have no rate for ${request.fiat.currency} right now.`, 422);
      }
      // USDC is a dollar. Rounded up, so the shop is never a fraction short.
      return BigInt(Math.ceil(usd * 1e6));
    }
    if (request.splToken !== USDC_MINT || !request.amount) {
      throw new SwapError('Wandapay pays shops that ask for a set amount of USDC.', 422);
    }
    const units = toBaseUnits(request.amount, USDC_DECIMALS);
    if (!units) throw new SwapError('That payment request has no valid amount.', 422);
    return units;
  }

  return {
    owed,

    /** Builds one transaction that pays the shop exact USDC, swapping from the chosen token first. */
    async quote(input: {
      request: PayRequest;
      payWith: string;
      taker: string;
      slippageBps: number;
    }): Promise<PayQuote> {
      const { request, payWith, taker, slippageBps } = input;
      if (!isSolanaAddress(taker) || !isSolanaAddress(payWith)) {
        throw new SwapError('That is not a wallet or token address', 400);
      }
      if (taker === request.recipient) throw new SwapError('You cannot pay yourself.', 422);
      if (!(slippageBps >= 1 && slippageBps <= MAX_SLIPPAGE_BPS)) {
        throw new SwapError(`Slippage must be between 0.01% and ${MAX_SLIPPAGE_BPS / 100}%`, 400);
      }
      const required = await owed(request);
      if (required > MAX_PAY_USDC) {
        throw new SwapError('This is too large to pay from a scan. Pay it another way.', 422);
      }

      const instructions: Instruction[] = [];
      let payUnits: bigint;
      let blockhash: { blockhash: string; lastValidBlockHeight: number };
      let lookupTables: Record<string, string[]> | null = null;
      let change = 0n;

      if (payWith === USDC_MINT) {
        payUnits = required;
        const latest = await rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>(
          'getLatestBlockhash',
          [{ commitment: 'confirmed' }],
        );
        blockhash = latest.value;
      } else {
        const price = await usdPrice(payWith);
        if (!price || price <= 0) {
          throw new SwapError('We have no price for this token, so it cannot pay.', 422);
        }
        const inDecimals = await decimals(payWith);
        const slippage = slippageBps / 10_000;
        // First guess from the price, then corrected from Jupiter's own quote until the least
        // it will pay out covers the bill.
        let amount = BigInt(
          Math.ceil((Number(required) / 1e6 / price) * (1 + slippage + 0.005) * 10 ** inDecimals),
        );
        let found: Build | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const candidate = await build(payWith, amount, taker, slippageBps);
          const least = BigInt(candidate.otherAmountThreshold);
          if (least >= required && least <= (required * 103n) / 100n) {
            found = candidate;
            break;
          }
          if (least >= required && attempt === 2) {
            found = candidate;
            break;
          }
          // Scale the amount by how far off the minimum was, with a hair of margin.
          amount = (amount * required * 1002n) / (least > 0n ? least : 1n) / 1000n + 1n;
        }
        if (!found) throw new SwapError('We could not price this payment closely enough.', 503);

        payUnits = BigInt(found.inAmount);
        change = BigInt(found.otherAmountThreshold) - required;
        blockhash = {
          blockhash: base58(found.blockhashWithMetadata.blockhash),
          lastValidBlockHeight: found.blockhashWithMetadata.lastValidBlockHeight,
        };
        lookupTables = found.addressesByLookupTableAddress;
        instructions.push(
          ...found.computeBudgetInstructions.map(fromJupiter),
          ...found.setupInstructions.map(fromJupiter),
          fromJupiter(found.swapInstruction),
          ...(found.cleanupInstruction ? [fromJupiter(found.cleanupInstruction)] : []),
          ...found.otherInstructions.map(fromJupiter),
        );
      }

      instructions.push(
        await createUsdcAccount(taker, request.recipient),
        await transferUsdc(taker, request.recipient, required, request.references),
      );

      const assemble = (units: number) =>
        buildTransaction({
          payer: taker,
          instructions: [setComputeUnitLimit(units), ...instructions],
          blockhash: blockhash.blockhash,
          lastValidBlockHeight: blockhash.lastValidBlockHeight,
          lookupTables,
        });

      // Run it once with room to spare to learn what it needs, then fit the limit to that.
      let transaction = assemble(1_400_000);
      let simulation: Simulation & { unitsConsumed?: number };
      try {
        simulation = await simulate(transaction);
        if (!simulation.err && simulation.unitsConsumed) {
          transaction = assemble(Math.min(1_400_000, Math.ceil(simulation.unitsConsumed * 1.2)));
          simulation = await simulate(transaction);
        }
      } catch {
        throw new SwapError('We could not test this payment on the chain. Try again shortly.', 503);
      }
      if (simulation.err) {
        throw new SwapError(
          'This payment would fail on the chain, so it was stopped before you could sign. You may not have enough of this token.',
          422,
        );
      }

      let networkCost: bigint;
      try {
        const takerIndex = takerIndexOf(transaction, taker);
        ({ networkCost } = judgePay(walletChanges(simulation, taker, takerIndex), {
          payMint: payWith,
          maxSpend: payUnits,
        }));
        if (gainedBy(simulation, request.recipient, USDC_MINT) < required) {
          throw new SwapRefused('This payment would not pay the shop in full');
        }
      } catch (error) {
        if (error instanceof SwapRefused) throw new SwapError(error.message, 422);
        throw error;
      }

      await options.issued?.remember(transaction);
      const payDecimals = payWith === USDC_MINT ? USDC_DECIMALS : await decimals(payWith);
      const price = payWith === USDC_MINT ? 1 : await usdPrice(payWith);
      return {
        transaction,
        payMint: payWith,
        payAmount: fromBaseUnits(payUnits, payDecimals),
        payUsd: price ? (Number(payUnits) / 10 ** payDecimals) * price : null,
        merchantReceives: fromBaseUnits(required, USDC_DECIMALS),
        changeUsdc: fromBaseUnits(change > 0n ? change : 0n, USDC_DECIMALS),
        networkCostSol: fromBaseUnits(networkCost, SOL_DECIMALS),
        slippagePercent: slippageBps / 100,
        expiresIn: PAY_QUOTE_SECONDS,
      };
    },

    /** Sends the wallet-signed payment and waits for the chain to confirm it. */
    async submit(signedTransaction: string): Promise<SwapSubmitResponse> {
      // Not an open relay: only a payment built and checked here a few minutes ago goes out.
      if (options.issued && !(await options.issued.has(signedTransaction))) {
        return {
          status: 'failed',
          message:
            'This payment was not prepared by Wandapay, or its quote expired. Nothing was taken.',
        };
      }
      let signature: string;
      try {
        signature = await rpc<string>('sendTransaction', [
          signedTransaction,
          {
            encoding: 'base64',
            skipPreflight: false,
            preflightCommitment: 'confirmed',
            maxRetries: 5,
          },
        ]);
      } catch {
        return {
          status: 'failed',
          message: 'The network refused the payment. Nothing was taken. Try again.',
        };
      }
      const unsure = {
        status: 'unknown' as const,
        signature,
        message:
          'We could not confirm the payment yet. It may still go through: check your wallet before paying again.',
      };
      for (let waited = 0; waited < 45_000; waited += 1_500) {
        await wait(1_500);
        try {
          const { value } = await rpc<{
            value: ({ err: unknown; confirmationStatus?: string } | null)[];
          }>('getSignatureStatuses', [[signature]]);
          const status = value[0];
          if (status?.err) {
            return {
              status: 'failed',
              signature,
              message: 'The payment failed on the chain. Nothing was taken. Try again.',
            };
          }
          if (
            status?.confirmationStatus === 'confirmed' ||
            status?.confirmationStatus === 'finalized'
          ) {
            return { status: 'success', signature, message: 'Paid.' };
          }
        } catch {
          // A busy node: try again on the next round.
        }
      }
      return unsure;
    },
  };
}

export type PayService = ReturnType<typeof createPayService>;

/** Where the payer sits among the signers of a base64 transaction. */
function takerIndexOf(transaction: string, taker: string): number {
  const decoded = getTransactionDecoder().decode(getBase64Encoder().encode(transaction));
  const message = getCompiledTransactionMessageDecoder().decode(decoded.messageBytes);
  const index = message.staticAccounts.findIndex((entry) => entry === taker);
  if (index < 0 || index >= message.header.numSignerAccounts) {
    throw new SwapRefused('The payment transaction is not one this wallet signs');
  }
  return index;
}
