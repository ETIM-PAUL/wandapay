/** Wrapped SOL: the address swaps and prices use for native SOL. */
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

export interface TokenRecord {
  /** The token's address on Solana mainnet. */
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  logoUrl: string | null;
  /** Null for a token CoinGecko does not list. */
  coinId: string | null;
}

/** Another token the same ticker could have meant. */
export interface TokenMatch {
  mint: string;
  symbol: string;
  name: string;
  coinId: string | null;
}

export interface ResolveResponse {
  token: TokenRecord;
  alternatives: TokenMatch[];
  attribution: string;
}

export interface SearchResponse {
  /** Tokens on Solana that match, the biggest first. */
  results: TokenMatch[];
  attribution: string;
}

/**
 * What a typed, pasted or scanned string refers to.
 * `symbol` is a ticker written as "$BONK"; `word` could be a ticker or a CoinGecko ID.
 */
export type TokenInput =
  | { kind: 'mint'; mint: string }
  | { kind: 'coinId'; coinId: string }
  | { kind: 'symbol'; symbol: string }
  | { kind: 'word'; word: string };

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** True for a base58 string that decodes to exactly 32 bytes, as every Solana address does. */
export function isSolanaAddress(value: unknown): boolean {
  // Request bodies are untrusted: anything that is not a string is simply not an address.
  if (typeof value !== 'string') return false;
  if (value.length < 32 || value.length > 44) return false;
  const bytes: number[] = [];
  for (const char of value) {
    let carry = BASE58.indexOf(char);
    if (carry < 0) return false;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i]! * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    for (; carry > 0; carry >>= 8) bytes.push(carry & 0xff);
  }
  const leadingZeros = value.length - value.replace(/^1+/, '').length;
  return bytes.length + leadingZeros === 32;
}

/** Sites whose links name a token. Links from anywhere else are not trusted to. */
const LINKS: { host: string; path: RegExp; kind: 'mint' | 'coinId' }[] = [
  { host: 'solscan.io', path: /^\/token\/([^/]+)/, kind: 'mint' },
  { host: 'explorer.solana.com', path: /^\/address\/([^/]+)/, kind: 'mint' },
  { host: 'birdeye.so', path: /^(?:\/solana)?\/token\/([^/]+)/, kind: 'mint' },
  { host: 'pump.fun', path: /^\/(?:coin\/)?([^/]+)/, kind: 'mint' },
  { host: 'jup.ag', path: /^\/tokens\/([^/]+)/, kind: 'mint' },
  { host: 'geckoterminal.com', path: /^\/solana\/tokens\/([^/]+)/, kind: 'mint' },
  { host: 'coingecko.com', path: /^(?:\/[a-z-]{2,5})?\/coins\/([a-z0-9-]+)/, kind: 'coinId' },
];

/** Returns undefined when the string does not point at a token. */
export function parseTokenInput(raw: string): TokenInput | undefined {
  const value = raw.trim();
  if (isSolanaAddress(value)) return { kind: 'mint', mint: value };
  if (/^solana:/i.test(value)) return parseSolanaPay(value.slice('solana:'.length));
  if (/^https?:\/\//i.test(value)) return parseLink(value);

  const symbol = /^\$([A-Za-z0-9]{1,15})$/.exec(value)?.[1];
  if (symbol) return { kind: 'symbol', symbol: symbol.toLowerCase() };
  if (/^[A-Za-z0-9]{1,30}$/.test(value)) return { kind: 'word', word: value.toLowerCase() };
  if (/^[a-z0-9-]{1,100}$/.test(value)) return { kind: 'coinId', coinId: value };
  return undefined;
}

/**
 * A Solana Pay transfer request names a wallet to pay, then optionally the token in `spl-token`.
 * Without one it asks for SOL. A transaction request (a link after "solana:") names no token.
 */
function parseSolanaPay(rest: string): TokenInput | undefined {
  const [recipient = '', query = ''] = rest.split('?', 2);
  if (!isSolanaAddress(recipient)) return undefined;
  // Addresses are plain base58, so there is nothing to URL-decode.
  const mint = /(?:^|&)spl-token=([^&]*)/.exec(query)?.[1];
  if (mint === undefined) return { kind: 'mint', mint: SOL_MINT };
  return isSolanaAddress(mint) ? { kind: 'mint', mint } : undefined;
}

function parseLink(value: string): TokenInput | undefined {
  const match = /^https?:\/\/(?:www\.)?([a-z0-9.-]+)(\/[^?#]*)/i.exec(value);
  if (!match) return undefined;
  const [, host = '', path = ''] = match;
  const link = LINKS.find((entry) => entry.host === host.toLowerCase());
  const found = link?.path.exec(path)?.[1];
  if (!link || !found) return undefined;
  if (link.kind === 'coinId') return { kind: 'coinId', coinId: found };
  return isSolanaAddress(found) ? { kind: 'mint', mint: found } : undefined;
}
