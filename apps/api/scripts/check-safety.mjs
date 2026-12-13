/**
 * Phase 9 check: 31 labelled tokens get the expected verdict. Needs a CoinGecko key on the server.
 * Start the API, then: node apps/api/scripts/check-safety.mjs [url]
 *
 * Markets move: a token's right label can change, above all the small ones. Update a label only
 * after looking at the token, never just to make this pass.
 */
import { TOKENS } from './test-tokens.mjs';

const BASE = process.argv[2] ?? 'http://localhost:3000';

/** Established tokens are expected safe, apart from these. */
const NOT_SAFE = { trump: 'caution' }; // Ten wallets hold most of its supply.

/** Small and new tokens, labelled on 2026-12-13 from their pools. */
const SMALL = [
  // A day old, with about $100K in its pool.
  ['BEAT', '3yEaiiDXzAsvSkEpoksMH6UPMhoMym1bwDTfqyd4pump', 'caution'],
  // Minutes old, with a few thousand dollars or less to sell into.
  ['HANS', '2iLVBWn4KyHZF3dUXr3b7swK3YAM58aWzKeuHvFdpump', 'risky'],
  ['XMRG', '384KwKuSLY89d9QeFcK5d2eAzwaBgLDmeqKxWMYupump', 'risky'],
  ['SOOTS', 'G45fagxFLddjpPwz4bHxZbm533puPshp6UJS12Yspump', 'risky'],
  ['GOAT', '8zzgVLFDrAUGw9tmxthQyZyz8uMicTkVUsKPU7wFpump', 'risky'],
  ['MFRG', 'Bb7VEBuLKW5rZcoY8jfFxk2SijNWhCMe2sBnaYdLpump', 'risky'],
  ['ZION', '6BUjknfxrcuZVj6AeR83dA2xT2GgkJpD5zwgGh5bpump', 'risky'],
  ['UK', 'Hsmrabif5PvNsE1TgctdERJBmqrbgaroZbmAg7HZpump', 'risky'],
  ['police', '95qzrmnJWp9UPmijkjyrHeGpRvbY9U7U9PdH1DqPpump', 'risky'],
  ['INUX', 'FPE8WSAErBb5p9BjC6TXrx1abuLz9g18yZcFnxYJpump', 'risky'],
];

const LABELLED = [
  ['sol', 'So11111111111111111111111111111111111111112', 'safe'],
  ...TOKENS.map(([ticker, mint]) => [ticker, mint, NOT_SAFE[ticker] ?? 'safe']),
  ...SMALL,
];

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

let passed = 0;
for (const [ticker, mint, expected] of LABELLED) {
  let response;
  let body;
  for (let attempt = 1; attempt <= 6; attempt++) {
    response = await fetch(`${BASE}/v1/tokens/${mint}/safety`);
    body = await response.json();
    // Busy or rate limited: wait and retry.
    if (response.status < 500 || /API key/.test(body.error)) break;
    await wait(20);
  }
  const right = body.verdict === expected;
  if (right) passed++;
  console.log(
    `${right ? 'ok  ' : 'MISS'} ${ticker.padEnd(9)} expected ${expected.padEnd(8)} got ${body.verdict ?? `${response.status} ${body.error}`}`,
  );
  for (const reason of body.reasons ?? []) console.log(`       ${reason.level}: ${reason.text}`);
}
console.log(`${passed} of ${LABELLED.length} tokens got the expected verdict`);
process.exit(passed === LABELLED.length ? 0 : 1);
