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
npm run android:dev -w @wandapay/mobile  # dev build (devnet) on a device or emulator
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

- **Home**: total balance in your currency, 24 hour change, profit and loss, a Seeker Genesis perks card for holders, and the home-screen widgets.
- **Scan** (top right of every tab): QR codes, price tags (Price Lens), NFC stickers and pasted addresses or Solana Pay links.
- **Token page**: price, safety verdict, chart, liquidity, Buy and Sell (Jupiter swaps, simulated and shown before you sign), alerts, What If, and a shareable buy link (Solana Blink).
- **Markets** and **Stocks and real assets**: search, trending, tokenized shares, funds and treasuries.
- **Pay**: scan or tap a shop's Solana Pay code and pay with any token you hold. The shop receives exact USDC. Payments mint an NFT receipt and loyalty stamps.
- **Shop**: merchant mode with QR and NFC charges, payment alerts, a sales widget and loyalty settings.
- **Rewind**: swipeable weekly recap (Crypto Wrapped in December), trader badges, Moments pushes, and What If with "Start it now" recurring-buy reminders (you sign every buy).
- Every screen ends with "Data by CoinGecko API", a not-financial-advice note and links to the privacy policy and terms (`apps/mobile/src/features/legal/text.ts`).

On the emulator, open a screen directly with `adb shell am start -a android.intent.action.VIEW -d wandapay-dev://token/<address>`.

Never commit secrets: keys live in `apps/api/.env` (see `.env.example`), and the app holds no key at all.

## Environments

Everything defaults to `prod`. A build or an API started without `APP_ENV` is the real app on mainnet.

| `APP_ENV` | Solana cluster | Android package |
| --- | --- | --- |
| `prod` (default) | mainnet-beta | `com.wandapay.app` |
| `dev` | devnet | `com.wandapay.app.dev` |
| `staging` | devnet | `com.wandapay.app.staging` |

A prod app build needs `API_URL` set to the production API's https address, and a prod API needs `SOLANA_RPC_URL` (a private RPC). Only dev and staging builds show the environment footer on Home. `SOLANA_CLUSTER=mainnet-beta` puts a dev or staging build on mainnet too.

## CI and deploys

Every pull request runs the checks and builds a production APK (download it from the run's artifacts). Merging to `main` also deploys the API to Fly ([fly.toml](fly.toml)).

First deploy, from the repo root:

```sh
fly apps create wandapay-api
fly secrets set SOLANA_RPC_URL=<private RPC URL> COINGECKO_API_KEY=<key> --stage
fly deploy --remote-only --ha=false
```

For automatic deploys, add the GitHub secret `FLY_API_TOKEN` (from `fly tokens create deploy`) and the repository variable `PROD_API_URL` (`https://wandapay-api.fly.dev`, baked into the APK).

Keep the API on one machine: the alert timer and the cache live inside it.

Secrets live in Fly secrets and GitHub secrets, never in the repo or the APK.
