# Wandapay

Android app for Solana Seeker: discover, check, buy, watch and spend, priced in local currency.

## Layout

| Path | What it is |
| --- | --- |
| `apps/mobile` | Expo (React Native) app |
| `apps/api` | Node API; the only place API keys live |
| `packages/shared` | Types and environment config used by both |

## Run it

Needs Node 22, and for Android builds, JDK 17 and the Android SDK.

```sh
npm install
cp .env.example apps/api/.env
npm run api                          # http://localhost:3000/health
npm run android -w @wandapay/mobile  # builds and installs on a device or emulator
npm run check                        # lint, format, types, tests
```

### Test the wallet without a real one

The app connects through [Seeker Connect](https://github.com/solana-mobile/seeker-connect), which speaks Mobile Wallet Adapter. On an emulator, use fakewallet, Solana Mobile's test wallet:

```sh
gh release download '@solana-mobile/wallet-standard-mobile@0.7.2' -R solana-mobile/mobile-wallet-adapter -p fakewallet-v1-debug.apk
adb install -r fakewallet-v1-debug.apk
```

Keep one wallet installed at a time: with two, Android shows a chooser and the connection times out.

The mobile app's wallet layer comes from Solana Mobile's official [`expo-kit-minimal`](https://github.com/solana-mobile/templates/tree/main/mobile/expo-kit-minimal) template: its Seeker Connect provider, crypto polyfill, Metro setup and package set.

## How CoinGecko API is used

The API server is the only place the CoinGecko key lives. The app asks it for prices in the user's currency:

```sh
curl -H 'x-wandapay-currency: NGN' 'http://localhost:3000/v1/prices?ids=solana'
```

- `/simple/price` and `/simple/supported_vs_currencies`, cached and shared between users (prices for 60 seconds).
- A rate limit guard keeps calls within the plan, and the last price is served, marked stale, if CoinGecko can't be reached.
- With a paid plan, `COINGECKO_WEBSOCKET=true` streams live prices from the `CGSimplePrice` channel.
- `GET /v1/usage` counts calls and cache hits (not in production).

### Finding tokens

`GET /v1/tokens/resolve?q=` turns a token address, ticker, CoinGecko ID, token link or Solana Pay QR payload into one record: address, name, symbol, decimals, logo and CoinGecko ID.

- `/coins/list` with platforms maps CoinGecko coins to Solana addresses. `/search` ranks coins that share a ticker.
- With a key, `/onchain/networks/solana/tokens/{address}` and `/onchain/search/pools` cover tokens CoinGecko does not list. Without one, only listed tokens resolve.
- `node apps/api/scripts/check-tokens.mjs` checks 20 tokens against a running API.

### Prices in local currency

`GET /v1/prices?ids=&mints=` prices coins by CoinGecko ID and tokens by address, in the currency the app sends.

- Listed tokens use `/simple/price`. With a key, unlisted ones use `/onchain/simple/networks/solana/token_price/{addresses}`, converted with `/exchange_rates`.
- For currencies `/simple/supported_vs_currencies` lacks (GHS, KES, EGP, XOF), the US dollar price is converted with the public domain [currency-api](https://github.com/fawazahmed0/exchange-api) and marked approximate (≈).
- With a paid plan, live prices stream over `CGSimplePrice` and `OnchainSimpleTokenPrice`.
- `node apps/api/scripts/check-prices.mjs` checks that 20 tokens are priced, and fast from cache.

### Liquidity and charts

`GET /v1/tokens/{address}/market` sums up a token's pools: liquidity, 24 hour volume, pool age, trade counts and recent sell pressure. `GET /v1/tokens/{address}/chart?range=1D|1W|1M|1Y` returns candles. Both need a key. Only pools against SOL, stablecoins and a few other major tokens count, because anyone can fake a huge pool against a token they made up. Without a paid plan, price history goes back about six months.

- `/onchain/networks/solana/tokens/{address}/pools`
- `/onchain/networks/solana/pools/{pool}/trades`
- `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}`
- With a key, `node apps/api/scripts/check-market.mjs` checks the summary for 20 tokens.

### Safety verdict

`GET /v1/tokens/{address}/safety` answers safe, caution or risky with up to five plain reasons. It is a guide, not financial advice.

- CoinGecko `/onchain/networks/solana/tokens/{address}/info` (holder concentration, honeypot flag) and the liquidity, pool age and sell pressure above.
- What the creator can still do (mint more, freeze, seize, tax transfers) is read from the mint account on Solana mainnet.
- A token with a CoinGecko market value of $20M or more (`/coins/markets`) counts as established: powers its creator kept and recent selling weigh less.
- A Jupiter quote buys and sells back $100 (or `?usd=`) to see how much would be lost. Nothing is traded.
- `node apps/api/scripts/check-safety.mjs` checks 31 labelled tokens.

### Wallet data

`GET /v1/wallets/{address}` gives what a wallet holds, what it is worth in the user's currency, and profit and loss per token. `GET /v1/wallets/{address}/trades` lists its recent trades.

- Balances come from the Solana node in `MAINNET_RPC_URL` (a Helius URL works as it is).
- With an Analyst plan or above, profit, loss and trades come from CoinGecko: `/onchain/wallets/{address}/pnl` and `/onchain/networks/solana/wallets/{address}/trades` (last 30 days).
- Without one, they are worked out from the wallet's 200 newest transactions at average cost. Trades against SOL are valued with `/coins/solana/market_chart` (hourly), trades against dollar coins at face value, and other swaps are left unpriced. Tokens that arrived without a trade have no known cost and are marked `partial`.
- History builds up over several requests when the node is slow, and `complete` stays false until it is all in.
- `node apps/api/scripts/check-wallet.mjs <wallet>` compares holdings with the node and lists trades to check by hand.

Data by CoinGecko API.

## In the app

- **Home**, once a wallet is connected: total balance in your currency, the price-driven change over 24 hours, profit from sales and on what you hold, today's biggest moves and trades, and each token (tap one for its page). Balances are always read from mainnet. Alerts are not built yet.
- **Scan** (top right of every tab) reads a QR code with the camera, or takes a pasted address, ticker or token link, and opens the token.
- **Token page**: price, safety verdict, price chart and liquidity in your currency. Setting an alert and buying are not built yet.
- **Markets**: search Solana tokens by name or ticker, or paste an address or link. `node apps/api/scripts/check-token-page.mjs` checks that 50 tokens open a full page (needs a CoinGecko key).
- **Home-screen widget**, small or wide: spendable balance (SOL and dollar coins), total, top mover and a Scan button. Android refreshes it about every 30 minutes. Amounts can be hidden from Home. The widget is native code, so rebuild the app after pulling it.
- **Stocks and real assets** (from Markets): tokenized shares, funds, treasuries and gold with a Solana token, each token's liquidity and how far it is from the average of all tokens tracking the same asset. CoinGecko gives no stock exchange price, so that is not compared.
- Paying from a scanned Solana Pay request, and reading price tags, are not built yet.

On the emulator, open a token directly with `adb shell am start -a android.intent.action.VIEW -d wandapay-dev://token/<address>`.

## Environments

| `APP_ENV` | Solana cluster | Android package |
| --- | --- | --- |
| `dev` | devnet | `com.wandapay.app.dev` |
| `staging` | devnet | `com.wandapay.app.staging` |
| `prod` | mainnet-beta | `com.wandapay.app` |

## CI

Every pull request runs the checks, builds a staging APK (download it from the run's artifacts) and deploys the API to staging.

One-time setup:

1. In Render, create a Blueprint from this repo (`render.yaml`). Set `SOLANA_RPC_URL` when asked.
2. In GitHub, create an environment called `staging` with the secret `RENDER_DEPLOY_HOOK_URL` (the staging service's deploy hook).
3. Add the repository variable `STAGING_API_URL` (the staging service's URL, no trailing slash).

Secrets live in GitHub environment secrets and Render environment variables, never in the repo or the APK.
