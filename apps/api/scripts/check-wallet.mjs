/**
 * Checks a wallet against a running API. Holdings are compared with what a Solana node reports, read
 * here independently. Trades are listed with explorer links, so profit and loss can be checked by
 * hand.
 *
 *   node apps/api/scripts/check-wallet.mjs <wallet> [apiUrl] [rpcUrl]
 */
const [
  wallet,
  api = 'http://localhost:3000',
  rpcUrl = process.env.MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com',
] = process.argv.slice(2);
if (!wallet) {
  console.error('Give a wallet address');
  process.exit(2);
}

const SOL = 'So11111111111111111111111111111111111111112';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function json(url, init) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, init);
    if (response.ok) return response.json();
    if (![429, 503].includes(response.status) || attempt === 6) {
      throw new Error(`${response.status} from ${new URL(url).pathname}`);
    }
    await wait(10_000);
  }
}

const rpc = async (method, params) =>
  (
    await json(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
  ).result;

// History loads a part at a time, so ask again until it is all there.
let portfolio;
for (let attempt = 1; attempt <= 30; attempt++) {
  portfolio = await json(`${api}/v1/wallets/${wallet}`);
  if (portfolio.pnl?.complete) break;
  await wait(10_000);
}

const expected = new Map([[SOL, (await rpc('getBalance', [wallet])).value / 1e9]]);
for (const programId of [
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
]) {
  const { value } = await rpc('getTokenAccountsByOwner', [
    wallet,
    { programId },
    { encoding: 'jsonParsed' },
  ]);
  for (const { account } of value) {
    const { mint, tokenAmount } = account.data.parsed.info;
    const nft = tokenAmount.decimals === 0 && tokenAmount.amount === '1';
    if (tokenAmount.amount === '0' || nft) continue;
    expected.set(mint, (expected.get(mint) ?? 0) + Number(tokenAmount.uiAmountString));
  }
}

let wrong = 0;
for (const [mint, amount] of expected) {
  const found = portfolio.holdings.find((h) => h.mint === mint)?.amount ?? 0;
  if (Math.abs(found - amount) > amount * 0.01) {
    wrong += 1;
    console.log(`WRONG ${mint}: the API says ${found}, the node says ${amount}`);
  }
}
console.log(`Holdings: ${expected.size - wrong} of ${expected.size} match the node within 1%`);
console.log(`Total: $${portfolio.totalValueUsd.toFixed(2)}`);

const { pnl } = portfolio;
if (pnl) {
  const complete = pnl.complete ? '' : ', history incomplete';
  console.log(
    `Profit and loss (${pnl.source}${complete}): realised $${pnl.realizedUsd.toFixed(2)}, ` +
      `unrealised $${pnl.unrealizedUsd.toFixed(2)}`,
  );
  for (const t of pnl.tokens) {
    console.log(
      `  ${(t.symbol ?? t.mint.slice(0, 6)).padEnd(10)} realised ${t.realizedUsd.toFixed(4)}  ` +
        `unrealised ${t.unrealizedUsd.toFixed(4)}  buys ${t.buys}  sells ${t.sells}` +
        (t.partial ? '  (partial)' : ''),
    );
  }
} else {
  console.log('Profit and loss could not be worked out');
}

const { trades } = await json(`${api}/v1/wallets/${wallet}/trades`);
console.log(`Trades: ${trades.length}`);
for (const t of trades.slice(0, 20)) {
  const side = (s) => `${s.amount} ${s.symbol ?? s.mint.slice(0, 6)}`;
  const value = t.valueUsd === null ? 'no price' : `$${t.valueUsd.toFixed(2)}`;
  console.log(`  ${t.time}  ${side(t.from)} -> ${side(t.to)}  ${value}`);
  console.log(`    https://solscan.io/tx/${t.signature}`);
}
process.exit(wrong === 0 && pnl?.complete ? 0 : 1);
