import { SOL_MINT } from '@wandapay/shared';

/** The parts of a simulation's answer the guard reads. */
export interface Simulation {
  err: unknown;
  preBalances: number[];
  postBalances: number[];
  preTokenBalances: TokenBalance[];
  postTokenBalances: TokenBalance[];
}

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

/** Fees and account rent a swap may take on top of the amount. A swap that costs more is refused. */
export const MAX_NETWORK_COST_LAMPORTS = 15_000_000n;

export class SwapRefused extends Error {}

export interface Changes {
  /** Net change per mint for the wallet. SOL includes wrapped SOL, fees and rent. */
  byMint: Map<string, bigint>;
}

/** What the transaction would do to the wallet's balances. */
export function walletChanges(simulation: Simulation, taker: string, takerIndex: number): Changes {
  const byMint = new Map<string, bigint>();
  const add = (mint: string, change: bigint) => byMint.set(mint, (byMint.get(mint) ?? 0n) + change);

  const pre = simulation.preBalances[takerIndex];
  const post = simulation.postBalances[takerIndex];
  if (pre === undefined || post === undefined) throw new SwapRefused('The simulation was empty');
  add(SOL_MINT, BigInt(post) - BigInt(pre));

  for (const entry of simulation.preTokenBalances) {
    if (entry.owner === taker) add(entry.mint, -BigInt(entry.uiTokenAmount.amount));
  }
  for (const entry of simulation.postTokenBalances) {
    if (entry.owner === taker) add(entry.mint, BigInt(entry.uiTokenAmount.amount));
  }
  return { byMint };
}

export interface Expectation {
  inputMint: string;
  outputMint: string;
  inAmount: bigint;
  /** What the router quoted. */
  outAmount: bigint;
  /** The least the output may be at the chosen slippage. */
  minOut: bigint;
}

export interface Outcome {
  spent: bigint;
  received: bigint;
  /** SOL spent on fees and rent. */
  networkCost: bigint;
}

/**
 * Checks the simulated transaction does what was asked and nothing else. The router built it,
 * but the wallet is about to sign it, so it must not take more than the amount, pay out less
 * than the minimum, or touch any other coin.
 */
export function judge(changes: Changes, expected: Expectation): Outcome {
  const { inputMint, outputMint, inAmount, outAmount, minOut } = expected;
  const change = (mint: string) => changes.byMint.get(mint) ?? 0n;

  for (const [mint, amount] of changes.byMint) {
    if (mint !== inputMint && mint !== outputMint && mint !== SOL_MINT && amount < 0n) {
      throw new SwapRefused('This swap would take a coin you did not choose');
    }
  }

  const spent = -change(inputMint);
  const received = change(outputMint);
  const solIsInput = inputMint === SOL_MINT;
  const solIsOutput = outputMint === SOL_MINT;

  // With SOL on one side, fees and rent are mixed into its change; allow only a small margin.
  const allowance = MAX_NETWORK_COST_LAMPORTS;
  if (spent > inAmount + (solIsInput ? allowance : 0n)) {
    throw new SwapRefused('This swap would spend more than you asked for');
  }
  if (received < minOut - (solIsOutput ? allowance : 0n)) {
    throw new SwapRefused('This swap would pay out less than the minimum');
  }
  if (!solIsInput && !solIsOutput && -change(SOL_MINT) > allowance) {
    throw new SwapRefused('This swap would cost too much in SOL fees');
  }

  const networkCost = solIsInput
    ? spent - inAmount
    : solIsOutput
      ? outAmount - received
      : -change(SOL_MINT);
  return { spent, received, networkCost: networkCost > 0n ? networkCost : 0n };
}

export interface PayExpectation {
  payMint: string;
  /** The most the payer may spend of `payMint`. */
  maxSpend: bigint;
}

/**
 * Checks a payment transaction only moves what the payer chose to spend, and that no other coin
 * leaves the wallet. Spare USDC from a swap staying with the payer is fine.
 */
export function judgePay(
  changes: Changes,
  expected: PayExpectation,
): { spent: bigint; networkCost: bigint } {
  const { payMint, maxSpend } = expected;
  const change = (mint: string) => changes.byMint.get(mint) ?? 0n;
  for (const [mint, amount] of changes.byMint) {
    if (mint !== payMint && mint !== SOL_MINT && amount < 0n) {
      throw new SwapRefused('This payment would take a coin you did not choose');
    }
  }
  const spent = -change(payMint);
  const paysInSol = payMint === SOL_MINT;
  if (spent > maxSpend + (paysInSol ? MAX_NETWORK_COST_LAMPORTS : 0n)) {
    throw new SwapRefused('This payment would spend more than the quote said');
  }
  if (!paysInSol && -change(SOL_MINT) > MAX_NETWORK_COST_LAMPORTS) {
    throw new SwapRefused('This payment would cost too much in SOL fees');
  }
  const networkCost = paysInSol ? spent - maxSpend : -change(SOL_MINT);
  return { spent: spent > 0n ? spent : 0n, networkCost: networkCost > 0n ? networkCost : 0n };
}

/** How much of `mint` the owner's accounts gain. Used to prove the shop is paid in full. */
export function gainedBy(simulation: Simulation, owner: string, mint: string): bigint {
  let gained = 0n;
  for (const entry of simulation.preTokenBalances) {
    if (entry.owner === owner && entry.mint === mint) gained -= BigInt(entry.uiTokenAmount.amount);
  }
  for (const entry of simulation.postTokenBalances) {
    if (entry.owner === owner && entry.mint === mint) gained += BigInt(entry.uiTokenAmount.amount);
  }
  return gained;
}
