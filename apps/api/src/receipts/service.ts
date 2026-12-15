import { USDC_MINT } from '@wandapay/shared';

import type { Cache } from '../cache';
import type { ChargeStore } from '../merchant/store';
import type { Rpc } from '../wallet/rpc';
import { type ReceiptFacts, receiptName } from './metadata';

const YEAR = 365 * 24 * 60 * 60;
/** Receipts one payer can be minted per day, so nobody can drain the authority's fees. */
const PER_PAYER_PER_DAY = 30;
/** Payments smaller than this (USDC) get no receipt. */
const MIN_USDC_UNITS = 100_000n;

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

interface ParsedTransaction {
  blockTime: number | null;
  meta: {
    err: unknown;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[] } };
}

export interface Minter {
  /** Mints a compressed receipt to `owner`. Returns the mint transaction's signature. */
  mint(owner: string, name: string, uri: string): Promise<string>;
}

export interface StoredReceipt extends ReceiptFacts {
  /** The mint transaction, once minted. */
  minted?: string;
}

export interface ReceiptServiceOptions {
  rpc: Rpc;
  cache: Cache;
  charges: ChargeStore;
  /** Null when no tree is set up: payments still work, and no receipts are minted. */
  minter: Minter | null;
  /** The API's public address, which wallets fetch the receipt's image and details from. */
  baseUrl: string;
  now?: () => number;
  onError?: (error: unknown) => void;
}

/** What a payment transaction did, read from the chain: who paid, who was paid, how much. */
export function readPayment(
  transaction: ParsedTransaction,
): { payer: string; merchant: string; units: bigint; accounts: string[] } | null {
  const meta = transaction.meta;
  if (!meta || meta.err) return null;
  const keys = transaction.transaction.message.accountKeys;
  const payer = keys.find((key) => key.signer)?.pubkey;
  if (!payer) return null;

  const gained = new Map<string, bigint>();
  const add = (entries: TokenBalance[] | undefined, sign: 1n | -1n) => {
    for (const entry of entries ?? []) {
      if (entry.mint !== USDC_MINT || !entry.owner) continue;
      gained.set(
        entry.owner,
        (gained.get(entry.owner) ?? 0n) + sign * BigInt(entry.uiTokenAmount.amount),
      );
    }
  };
  add(meta.postTokenBalances, 1n);
  add(meta.preTokenBalances, -1n);

  let merchant: string | null = null;
  let units = 0n;
  for (const [owner, change] of gained) {
    if (owner !== payer && change > units) {
      merchant = owner;
      units = change;
    }
  }
  return merchant ? { payer, merchant, units, accounts: keys.map((key) => key.pubkey) } : null;
}

export function createReceiptService(options: ReceiptServiceOptions) {
  const { rpc, cache, charges, minter, baseUrl } = options;
  const now = options.now ?? Date.now;
  const onError = options.onError ?? (() => undefined);

  async function stampFor(payer: string, merchant: string, every: number) {
    const key = `receipts:stamps:${merchant}:${payer}`;
    const count = ((await cache.get<number>(key)) ?? 0) + 1;
    // After a free item the card starts again.
    const number = ((count - 1) % every) + 1;
    await cache.set(key, count, YEAR);
    return { number, of: every };
  }

  return {
    get: (signature: string) => cache.get<StoredReceipt>(`receipts:${signature}`),

    /**
     * Mints the receipt for a payment the chain confirms. Safe to call twice: a payment gets one
     * receipt. Returns the receipt, or null when this payment earns none.
     */
    async issue(signature: string): Promise<StoredReceipt | null> {
      if (!minter) return null;
      const known = await cache.get<StoredReceipt>(`receipts:${signature}`);
      if (known) return known;

      const transaction = await rpc<ParsedTransaction | null>('getTransaction', [
        signature,
        { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
      ]);
      const payment = transaction && readPayment(transaction);
      if (!transaction || !payment || payment.units < MIN_USDC_UNITS) return null;

      const day = new Date(now()).toISOString().slice(0, 10);
      const limitKey = `receipts:day:${payment.payer}:${day}`;
      const today = (await cache.get<number>(limitKey)) ?? 0;
      if (today >= PER_PAYER_PER_DAY) return null;
      await cache.set(limitKey, today + 1, 2 * 24 * 60 * 60);

      // A charge made in Wandapay tells us the shop's name, price and loyalty card.
      const charge = (await charges.all()).find((entry) =>
        payment.accounts.includes(entry.reference),
      );
      const facts: StoredReceipt = {
        signature,
        payer: payment.payer,
        merchant: payment.merchant,
        usdc: (Number(payment.units) / 1e6).toString(),
        label: charge?.label ?? null,
        fiat: charge?.fiat ?? null,
        time: transaction.blockTime ?? Math.floor(now() / 1000),
        stamp:
          charge?.loyaltyEvery !== undefined
            ? await stampFor(payment.payer, payment.merchant, charge.loyaltyEvery)
            : null,
      };
      // Saved before minting so a second call cannot mint it again.
      await cache.set(`receipts:${signature}`, facts, YEAR);

      try {
        facts.minted = await minter.mint(
          payment.payer,
          receiptName(facts),
          `${baseUrl}/v1/receipts/${signature}.json`,
        );
        await cache.set(`receipts:${signature}`, facts, YEAR);
      } catch (error) {
        onError(error);
      }
      return facts;
    },
  };
}

export type ReceiptService = ReturnType<typeof createReceiptService>;
