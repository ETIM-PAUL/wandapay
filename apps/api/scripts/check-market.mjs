/**
 * Phase 8 check: every test token has a liquidity summary. Needs a CoinGecko key on the server.
 * Start the API, then: node apps/api/scripts/check-market.mjs [url]
 */
import { TOKENS } from './test-tokens.mjs';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const dollars = (value) => `$${Math.round(value).toLocaleString('en-US')}`;

let passed = 0;
for (const [ticker, mint] of TOKENS) {
  let response;
  let body;
  for (let attempt = 1; attempt <= 6; attempt++) {
    response = await fetch(`${BASE}/v1/tokens/${mint}/market`);
    body = await response.json();
    // Busy or rate limited: wait and retry.
    if (response.status < 500 || /API key/.test(body.error)) break;
    await wait(20);
  }
  const summary = body.summary;
  if (summary?.liquidityUsd > 0) passed++;
  console.log(
    ticker.padEnd(9),
    summary
      ? `${dollars(summary.liquidityUsd)} in ${summary.poolsCounted} pools, ${dollars(summary.volume24hUsd)} traded, ${summary.ageDays} days old`
      : `FAILED (${response.status} ${body.error})`,
  );
}
console.log(`${passed} of ${TOKENS.length} tokens have a liquidity summary`);
process.exit(passed === TOKENS.length ? 0 : 1);
