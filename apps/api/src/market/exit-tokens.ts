/**
 * Only pools against these count. Anyone can pair a made-up token with a real one and name any
 * price, which shows as billions of dollars of "liquidity" that nobody could ever get out.
 */
const EXIT_TOKENS = new Set([
  'So11111111111111111111111111111111111111112', // SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // jitoSOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', // mSOL
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', // JUP
]);

type Side = { data: { id: string } };

/** True when the other side of the token's pool is one of them. */
export function isExitPool(pool: { base_token: Side; quote_token: Side }, mint: string): boolean {
  const other = pool.base_token.data.id === `solana_${mint}` ? pool.quote_token : pool.base_token;
  return EXIT_TOKENS.has(other.data.id.replace('solana_', ''));
}
