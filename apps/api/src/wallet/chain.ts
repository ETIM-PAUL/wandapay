import { SOL_MINT } from '@wandapay/shared';

import type { Rpc } from './rpc';

const TOKEN_PROGRAMS = [
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
];
const LAMPORTS = 1e9;

interface TokenAccounts {
  value: {
    account: {
      data: {
        parsed: {
          info: { mint: string; tokenAmount: { amount: string; decimals: number } };
        };
      };
    };
  }[];
}

/** What the wallet holds now: token amounts by mint, with SOL under the wrapped SOL address. */
export async function readBalances(rpc: Rpc, wallet: string): Promise<Record<string, number>> {
  const [sol, ...accounts] = await Promise.all([
    rpc<{ value: number }>('getBalance', [wallet]),
    ...TOKEN_PROGRAMS.map((programId) =>
      rpc<TokenAccounts>('getTokenAccountsByOwner', [
        wallet,
        { programId },
        { encoding: 'jsonParsed' },
      ]),
    ),
  ]);

  const balances: Record<string, number> = {};
  if (sol.value > 0) balances[SOL_MINT] = sol.value / LAMPORTS;
  for (const { value } of accounts) {
    for (const { account } of value) {
      const { mint, tokenAmount } = account.data.parsed.info;
      const { amount, decimals } = tokenAmount;
      // One indivisible unit is an NFT, not money.
      if (amount === '0' || (decimals === 0 && amount === '1')) continue;
      balances[mint] = (balances[mint] ?? 0) + Number(amount) / 10 ** decimals;
    }
  }
  return balances;
}

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

export interface ParsedTransaction {
  blockTime?: number | null;
  meta: {
    err: unknown;
    fee: number;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: TokenBalance[] | null;
    postTokenBalances?: TokenBalance[] | null;
  } | null;
  transaction: { message: { accountKeys: ({ pubkey: string } | string)[] } };
}

/** How one transaction changed what the wallet holds. */
export interface Movement {
  signature: string;
  /** UNIX seconds. */
  time: number;
  /** Positive came in, negative went out. */
  changes: { mint: string; amount: number }[];
}

/** Null when the transaction failed or moved nothing of the wallet's. */
export function readMovement(
  wallet: string,
  signature: string,
  tx: ParsedTransaction,
): Movement | null {
  const { meta, blockTime } = tx;
  if (!meta || meta.err || !blockTime) return null;
  const keys = tx.transaction.message.accountKeys.map((key) =>
    typeof key === 'string' ? key : key.pubkey,
  );

  const tokens = new Map<string, number>();
  // SOL is counted across the wallet and its token accounts, so rent moved between them cancels
  // out, and wrapped SOL is included.
  const own = new Set<number>([keys.indexOf(wallet)]);
  for (const [list, sign] of [
    [meta.preTokenBalances, -1],
    [meta.postTokenBalances, 1],
  ] as const) {
    for (const { accountIndex, mint, owner, uiTokenAmount } of list ?? []) {
      if (owner !== wallet) continue;
      own.add(accountIndex);
      if (mint === SOL_MINT) continue;
      const value = Number(uiTokenAmount.amount) / 10 ** uiTokenAmount.decimals;
      tokens.set(mint, (tokens.get(mint) ?? 0) + sign * value);
    }
  }

  let lamports = 0;
  for (const index of own) {
    if (index >= 0) lamports += (meta.postBalances[index] ?? 0) - (meta.preBalances[index] ?? 0);
  }
  // The network fee is not part of what was traded.
  if (keys[0] === wallet) lamports += meta.fee;

  const changes = [...tokens]
    .map(([mint, amount]) => ({ mint, amount }))
    .filter((change) => Math.abs(change.amount) > 1e-9);
  const sol = lamports / LAMPORTS;
  // A token-for-token swap still costs a little SOL in deposits; that is not a side of the trade.
  const tokenSwap = changes.some((c) => c.amount > 0) && changes.some((c) => c.amount < 0);
  if (Math.abs(sol) > (tokenSwap ? 0.01 : 0.000_01)) changes.push({ mint: SOL_MINT, amount: sol });

  return changes.length > 0 ? { signature, time: blockTime, changes } : null;
}
