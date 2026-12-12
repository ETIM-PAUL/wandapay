/**
 * Phase 7 check: every test token has a price in local currency, and a cached one comes back in
 * under a second. Start the API, then: node apps/api/scripts/check-prices.mjs [url]
 * NGN is a currency CoinGecko quotes; GHS is one it doesn't, so it must be marked approximate.
 */
import { TOKENS } from './test-tokens.mjs';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const mints = TOKENS.map(([, mint]) => mint);
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

async function prices(currency, wanted) {
  for (let attempt = 1; ; attempt++) {
    const started = performance.now();
    const response = await fetch(`${BASE}/v1/prices?mints=${wanted.join(',')}`, {
      headers: { 'x-wandapay-currency': currency },
    });
    const body = await response.json();
    if (response.ok) return { body, ms: performance.now() - started };
    if (response.status < 500 || attempt === 12) {
      throw new Error(`${response.status} ${body.error}`);
    }
    await wait(20);
  }
}

let failed = false;
for (const currency of ['NGN', 'GHS']) {
  await prices(currency, mints);
  let slowest = 0;
  const missing = [];
  const wrongMark = [];
  for (const [ticker, mint] of TOKENS) {
    const { body, ms } = await prices(currency, [mint]);
    const price = body.prices[mint];
    slowest = Math.max(slowest, ms);
    if (!(price?.price > 0)) missing.push(ticker);
    else if (price.approximate !== (currency === 'GHS')) wrongMark.push(ticker);
    if (ticker === 'bonk' || ticker === 'usdc') {
      console.log(
        `${currency} ${ticker}: ${price?.approximate ? '≈' : ''}${price?.price.toPrecision(6)}`,
      );
    }
  }
  const ok = missing.length === 0 && wrongMark.length === 0 && slowest < 1000;
  failed ||= !ok;
  console.log(
    `${currency}: ${TOKENS.length - missing.length} of ${TOKENS.length} priced, slowest cached answer ${slowest.toFixed(0)} ms` +
      (missing.length ? `, missing ${missing.join(' ')}` : '') +
      (wrongMark.length ? `, wrong ≈ mark on ${wrongMark.join(' ')}` : ''),
  );
}
process.exit(failed ? 1 : 0);
