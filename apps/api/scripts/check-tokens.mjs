/**
 * Phase 6 check: 20 tokens must resolve to the right record from an address, a ticker and a
 * Solana Pay QR payload. Start the API, then: node apps/api/scripts/check-tokens.mjs [url]
 * Without a CoinGecko key this is slow (about 5 upstream calls a minute).
 */
import { TOKENS } from './test-tokens.mjs';

const BASE = process.argv[2] ?? 'http://localhost:3000';
/** Any wallet will do: a payment QR names who gets paid and, separately, the token. */
const WALLET = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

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
