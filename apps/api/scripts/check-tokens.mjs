/**
 * Phase 6 check: 20 tokens must resolve to the right record from an address, a ticker and a
 * Solana Pay QR payload. Start the API, then: node apps/api/scripts/check-tokens.mjs [url]
 * Without a CoinGecko key this is slow (about 5 upstream calls a minute).
 */
const BASE = process.argv[2] ?? 'http://localhost:3000';
/** Any wallet will do: a payment QR names who gets paid and, separately, the token. */
const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

const TOKENS = [
  ['usdc', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'],
  ['usdt', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'],
  ['bonk', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
  ['jup', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'],
  ['wif', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'],
  ['ray', '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R'],
  ['orca', 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE'],
  ['pyth', 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3'],
  ['jto', 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL'],
  ['msol', 'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So'],
  ['jitosol', 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn'],
  ['popcat', '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr'],
  ['mew', 'MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5'],
  ['render', 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof'],
  ['hnt', 'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux'],
  ['pengu', '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv'],
  ['w', '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ'],
  ['kmno', 'KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS'],
  ['trump', '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN'],
  ['fartcoin', '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump'],
];

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

async function resolve(input) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${BASE}/v1/tokens/resolve?q=${encodeURIComponent(input)}`);
    // 502 and 503 are CoinGecko being busy or our own guard holding back: wait and retry.
    if (response.status < 500 || attempt === 12) {
      return { status: response.status, body: await response.json() };
    }
    await wait(20);
  }
}

let passed = 0;
for (const [ticker, mint] of TOKENS) {
  const results = [];
  for (const [kind, input] of [
    ['address', mint],
    ['ticker', `$${ticker}`],
    ['QR', `solana:${WALLET}?spl-token=${mint}`],
  ]) {
    const { status, body } = await resolve(input);
    const token = body.token;
    const right = status === 200 && token.mint === mint && Number.isInteger(token.decimals);
    if (right) passed++;
    results.push(`${kind} ${right ? 'ok' : `FAILED (${status} ${token?.mint ?? body.error})`}`);
  }
  console.log(`${ticker.padEnd(9)}${results.join('  ')}`);
}
console.log(`${passed} of ${TOKENS.length * 3} inputs resolved to the right token`);
process.exit(passed === TOKENS.length * 3 ? 0 : 1);
