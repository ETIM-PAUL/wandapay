import { isSolanaAddress } from './tokens';

/** A Solana Pay transfer request: a wallet to pay, and optionally how much and in what. */
export interface PayRequest {
  recipient: string;
  /** In whole units of the token, as written in the link. */
  amount?: string;
  /** The token's address. Without one the request is for SOL. */
  splToken?: string;
  references: string[];
  label?: string;
  message?: string;
  /** A price in the shop's own currency, such as "NGN:4500". The payer's app works out the USDC. */
  fiat?: { currency: string; amount: number };
}

function decode(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  try {
    return decodeURIComponent(value.replace(/\+/g, ' ')).slice(0, 200);
  } catch {
    return undefined;
  }
}

/** Reads a "solana:" transfer link. Undefined for anything else, including transaction requests. */
export function parsePayRequest(raw: string): PayRequest | undefined {
  const value = raw.trim();
  if (value.length > 1024 || !/^solana:/i.test(value)) return undefined;
  const [recipient = '', query = ''] = value.slice('solana:'.length).split('?', 2);
  if (!isSolanaAddress(recipient)) return undefined;

  const params = new Map<string, string[]>();
  for (const pair of query.split('&')) {
    const [key = '', val = ''] = pair.split('=', 2);
    if (key) params.set(key, [...(params.get(key) ?? []), val]);
  }
  const one = (key: string) => params.get(key)?.[0];

  const amount = one('amount');
  if (amount !== undefined && !/^\d{1,15}(\.\d{1,18})?$/.test(amount)) return undefined;
  if (amount !== undefined && Number(amount) <= 0) return undefined;
  const splToken = one('spl-token');
  if (splToken !== undefined && !isSolanaAddress(splToken)) return undefined;
  const references = params.get('reference') ?? [];
  if (!references.every(isSolanaAddress)) return undefined;

  const fiatText = one('fiat');
  let fiat: PayRequest['fiat'];
  if (fiatText !== undefined) {
    const match = /^([A-Z]{3}):(\d{1,12}(?:\.\d{1,2})?)$/.exec(fiatText);
    if (!match || !(Number(match[2]) > 0)) return undefined;
    fiat = { currency: match[1]!, amount: Number(match[2]) };
  }

  return {
    recipient,
    amount,
    fiat,
    splToken,
    references,
    label: decode(one('label')),
    message: decode(one('message')),
  };
}

/** A price read off a tag or receipt. */
export interface TagPrice {
  amount: number;
  /** ISO 4217 code. */
  currency: string;
}

const SYMBOLS: [RegExp, string][] = [
  [/GH[₵C]|₵/i, 'GHS'],
  [/KSh|KES/i, 'KES'],
  [/₦|NGN|\bN(?=\s?\d)/, 'NGN'],
  [/ZAR/i, 'ZAR'],
  [/£|GBP/, 'GBP'],
  [/€|EUR/, 'EUR'],
  [/US\$|USD|\$/, 'USD'],
];
const NUMBER = String.raw`(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;

function toNumber(text: string): number {
  return Number(text.replace(/[,\s]/g, ''));
}

/**
 * Finds the first price in text read from a camera: a currency mark next to an amount, such as
 * "₦25,000", "GH₵ 12.50", "NGN 4,500" or "25,000 naira". Plain numbers are not prices.
 */
export function findTagPrice(text: string): TagPrice | undefined {
  const found: { index: number; price: TagPrice }[] = [];
  for (const [mark, currency] of SYMBOLS) {
    const before = new RegExp(`(?:${mark.source})\\s?${NUMBER}`, mark.flags.replace('g', '') + 'g');
    const after = new RegExp(`${NUMBER}\\s?(?:${mark.source})`, mark.flags.replace('g', '') + 'g');
    for (const regex of [before, after]) {
      for (const match of text.matchAll(regex)) {
        const amount = toNumber(match[1] ?? '');
        if (amount > 0 && Number.isFinite(amount)) {
          found.push({ index: match.index ?? 0, price: { amount, currency } });
        }
      }
    }
  }
  const naira = /(\d{1,3}(?:[,\s]\d{3})+|\d+)\s?naira/i.exec(text);
  if (naira) {
    found.push({
      index: naira.index,
      price: { amount: toNumber(naira[1] ?? ''), currency: 'NGN' },
    });
  }
  found.sort((a, b) => a.index - b.index);
  return found[0]?.price;
}

/**
 * Finds a token ticker in camera text: "$BONK", or a line that is only a short capitalised ticker.
 * Ordinary words are not tickers, so most text gives nothing.
 */
export function findTicker(text: string): string | undefined {
  const dollar = /\$([A-Za-z][A-Za-z0-9]{1,14})\b/.exec(text)?.[1];
  if (dollar) return dollar.toUpperCase();
  for (const line of text.split(/\r?\n/)) {
    const word = line.trim();
    if (/^[A-Z][A-Z0-9]{2,9}$/.test(word) && !/^\d+$/.test(word)) return word;
  }
  return undefined;
}

/** What a camera read of text means. */
export type TextScan =
  { kind: 'price'; price: TagPrice } | { kind: 'ticker'; ticker: string } | { kind: 'nothing' };

/** A price wins over a ticker: a tag often carries both a name and an amount. */
export function readCameraText(text: string): TextScan {
  const price = findTagPrice(text);
  if (price) return { kind: 'price', price };
  const ticker = findTicker(text);
  return ticker ? { kind: 'ticker', ticker } : { kind: 'nothing' };
}
