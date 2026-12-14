/**
 * Phase 13 check: each of 50 tokens opens a full token page (record, safety verdict, liquidity and
 * price chart). Needs a CoinGecko key on the server.
 * Start the API, then: node apps/api/scripts/check-token-page.mjs [url]
 */
import { TOKENS } from './test-tokens.mjs';

const BASE = process.argv[2] ?? 'http://localhost:3000';

/** Taken from the busiest Solana pools on 2026-12-14, on top of the well-known and tiny ones. */
const BUSY = [
  ['BROK', '2eqFvLZTCUNxNPSKVdcpjFPuudvP44fHSQVJHyVgETCH'],
  ['TWO', '7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump'],
  ['AgenC', '5yC9BM8KUsJTPbWPLfA2N8qH1s9V8DQ3Vcw1G6Jdpump'],
  ['Punch', 'NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump'],
  ['snowball', 'Gbu7JAKhTVtGyRryg8cYPiKNhonXpUqbrZuCDjfUpump'],
  ['PENGUIN', '8Jx8AAHj86wbQgUTjGuj6GTTL5Ps3cqxKRTvpaJApump'],
  ['WEIGHTS', '9vv3fTog9tHyUV14QyxoRf1zT8WaerH7pLfCbYj6pump'],
  ['BCAT', 'BfYb7sdw9kLajKh4iRdtD4LT2bGgjN5k2MV7mPJ1ETCH'],
  ['SKYNET', '2s9ycNwMgVCB4SWtXmTu14w1ospd88MVYZdHLVEHLdVC'],
  ['ORDILINK', '5yRkPBvmENw8xZ8ckW2PhTsc4i9PDq1Qn9cwMJksETCH'],
  ['FLOAT', 'Bv1a7cEj5aRnJQhMw4kRQqAFesMSd5LwcDnUzq52BMmr'],
  ['USELESS', 'Dz9mQ9NzkBcCsuGPFJ3r1bS4wgqKMHBPiVuniW8Mbonk'],
  ['Rizzmas', '85cQsFgbi8mBZxiPppbpPXuV7j1hA8tBwhjF4gKW6mHg'],
  ['ACT', 'GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump'],
  ['ETCHY', 'GM8EysYT8NRSsoULdeYShbRsUdhoUoiB9EN4eW3YETCH'],
  ['ORDYNALS', 'BTMoS9bQfNitPpZQkBrLW4Njd4G3GW7ESZyA7cxnETCH'],
  ['Inscribe', '7xTMhnKVyUBWQQbQRPBKiZNQ8NfpBwYCgSGiXD4Tpump'],
  ['mihao', '4CxjZyMNoF1p6eXHXHv1TWpS2X47CuUmLwtGe18spump'],
  ['MANIFEST', 'BCdwQBAn8dYB5YjTsoB6TdHAWokxv28k2oZUodERpump'],
];

/** The tiny new tokens of the safety check. */
const SMALL = [
  '3yEaiiDXzAsvSkEpoksMH6UPMhoMym1bwDTfqyd4pump',
  '2iLVBWn4KyHZF3dUXr3b7swK3YAM58aWzKeuHvFdpump',
  '384KwKuSLY89d9QeFcK5d2eAzwaBgLDmeqKxWMYupump',
  'G45fagxFLddjpPwz4bHxZbm533puPshp6UJS12Yspump',
  '8zzgVLFDrAUGw9tmxthQyZyz8uMicTkVUsKPU7wFpump',
  'Bb7VEBuLKW5rZcoY8jfFxk2SijNWhCMe2sBnaYdLpump',
  '6BUjknfxrcuZVj6AeR83dA2xT2GgkJpD5zwgGh5bpump',
  'Hsmrabif5PvNsE1TgctdERJBmqrbgaroZbmAg7HZpump',
  '95qzrmnJWp9UPmijkjyrHeGpRvbY9U7U9PdH1DqPpump',
  'FPE8WSAErBb5p9BjC6TXrx1abuLz9g18yZcFnxYJpump',
];

const ALL = [
  ['sol', 'So11111111111111111111111111111111111111112'],
  ...TOKENS,
  ...SMALL.map((mint) => [mint.slice(0, 4), mint]),
  ...BUSY,
];

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** Undefined when the part loads, otherwise why not. */
async function problem(path) {
  let response;
  let body;
  for (let attempt = 1; attempt <= 4; attempt++) {
    response = await fetch(`${BASE}${path}`);
    body = await response.json();
    // Busy or rate limited: wait and retry.
    if (response.status < 500 || /API key/.test(body.error)) break;
    await wait(20);
  }
  return response.ok ? undefined : `${response.status} ${body.error}`;
}

let passed = 0;
for (const [ticker, mint] of ALL) {
  const parts = {
    token: `/v1/tokens/resolve?q=${mint}`,
    safety: `/v1/tokens/${mint}/safety`,
    liquidity: `/v1/tokens/${mint}/market`,
    chart: `/v1/tokens/${mint}/chart?range=1D`,
  };
  const failed = [];
  for (const [part, path] of Object.entries(parts)) {
    const why = await problem(path);
    if (why) failed.push(`${part}: ${why}`);
  }
  if (!failed.length) passed++;
  console.log(`${failed.length ? 'MISS' : 'ok  '} ${ticker.padEnd(12)} ${failed.join('; ')}`);
}
console.log(`${passed} of ${ALL.length} tokens opened a full page`);
process.exit(passed === ALL.length ? 0 : 1);
