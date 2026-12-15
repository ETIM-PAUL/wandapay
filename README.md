# Wandapay

**Spend, check and grow your crypto in your own currency. Scan a code, see it in naira, pay a shop in seconds.**

![Wandapay](brand/x-banner.png)

Wandapay is an Android wallet companion for the Solana Seeker. It reads prices, safety signals, liquidity and wallet history from the CoinGecko API, shows everything in the user's own currency (naira, cedi, shilling, dollar and more), and turns that into things people actually do: check a token before buying it, pay a shop with any token they hold, take payments as a shop, and look back on their week.

It never holds money and never sees a private key. Your wallet app signs every transaction.

`Solana mainnet` · `Android + Seeker Connect (Mobile Wallet Adapter)` · `CoinGecko API (REST + WebSocket)` · `Jupiter swaps` · `Solana Pay` · `Expo + Fastify` · `TypeScript`

Built for the CoinGecko × Superteam **Long Tail** hackathon, Seeker Mobile Apps track.

---

## The problem

Crypto apps show prices in dollars and assume you trade for a living. For most people on the Seeker, especially across Africa, that is the wrong starting point:

- **Prices in dollars mean maths before every decision.** What is that token in naira? What does this shop's ₦4,500 bill cost me in the token I hold?
- **Nobody tells you a token is a trap.** New tokens can be minted without limit, frozen, or impossible to sell. The signs are public, but buried in places only experts read.
- **Paying a shop with crypto is a chore.** Shops want a fixed amount of a stable coin. Customers hold something else.
- **Apps show a number and no meaning.** "Up 12%" is not "you made ₦14,000 this week."

## What Wandapay does

### Know before you buy

- **Everything in your currency.** Prices, balances, profit and loss, and What If figures are converted for you. Currencies CoinGecko does not quote directly (GHS, KES, EGP, XOF) are converted from the dollar price and marked approximate.
- **Safety verdict: safe, caution or risky,** with up to five plain reasons. It combines CoinGecko's token info (holder concentration, honeypot flag), liquidity depth, pool age and sell pressure, plus what the token's creator can still do (mint more, freeze, take tokens, tax transfers), read straight from the mint account on Solana. A Jupiter round trip checks that a $100 swap can be sold back without a big loss. It is a guide, not financial advice, and the app says so every time.
- **Token page.** Price, chart, liquidity, pools, safety, alerts and Buy / Sell in one place.
- **Markets and real assets.** Search any Solana token by name, ticker, address or link. Browse tokenized stocks, funds, treasuries and gold, each shown with its premium or discount to the real asset and its liquidity.

### Scan, tap, pay

- **One Scan button on every tab.** It reads token QR codes, Solana Pay requests, **price tags** (Price Lens: point at ₦4,500 and see it in SOL or USDC), and **NFC stickers**.
- **Pay a shop with any token you hold.** The shop asks for an exact amount of USDC. Wandapay ranks what you hold (holdings that cover it with room to spare, deep liquidity, best 24 hour mover first), builds one transaction that swaps if needed and pays the exact amount, simulates it on the chain, and shows what you spend, what the shop receives and the network cost before you sign.
- **Swap.** Jupiter swaps from the token page with a slippage limit (0.5%, 1% or 3%, never above 5%), a 30 second quote lock and a clear review card. Risky or unchecked tokens need an extra confirmation.
- **Alerts.** Push alerts when a token's price crosses a line, its liquidity falls, or holders concentrate.

### Take payments

- **Shop mode.** A shopkeeper enters ₦4,500 and gets a QR code or an NFC sticker. Wandapay turns it into a Solana Pay request for the right amount of USDC and watches the chain. When the payment lands: a push ("₦4,500 received"), a sales total, and a home-screen sales widget.
- **NFT receipts and loyalty.** Every payment can mint a compressed NFT receipt (Metaplex Bubblegum) to the payer, and shops can run "every 5th coffee free" loyalty stamps.

### Look back, look ahead

- **Weekly Rewind.** Swipeable cards: trades, best move, profit in your currency, favourite token. Crypto Wrapped for the year in December. Trader badges (Diamond Hands, Dip Sniper, Stablecoin Saver, Quick Flipper, Explorer) are for fun, not a score.
- **Moments.** A push when a token you hold hits an all-time high, is up 50% since you bought it, or reaches its one-year mark.
- **What If.** "If you had saved ₦10,000 in SOL every week for a year." Computed from CoinGecko's daily history. **Start it now** sets up a recurring-buy reminder: Wandapay reminds you on your schedule and opens the buy ready to review. You sign every purchase.
- **Share as a Blink.** A buy link or a payment request as a Solana Action that opens in any Blink-aware wallet.

### Made for the Seeker

- **Seeker Genesis Token perks,** read from the chain with the official `@solana-mobile/skr-genesis-token` package.
- **Seeker Connect** for wallet connection, **home-screen widgets** (balance and sales), **NFC**, and **`solana:` deep links** from other apps.
- **Biometric lock.** The app opens behind your fingerprint or screen lock and asks again before sensitive changes. The lock only protects the app. It never touches keys.

## How CoinGecko API is used

CoinGecko is the data layer, and the API server is the only place its key lives.

| Feature | CoinGecko endpoints |
| --- | --- |
| Prices in any currency | `/simple/price`, `/simple/supported_vs_currencies`, `/exchange_rates` |
| Finding tokens | `/coins/list` (with platforms), `/search`, `/coins/{id}`, onchain token and pool search |
| Safety verdict | `/onchain/networks/solana/tokens/{address}/info`, `/coins/markets` |
| Liquidity, pools, sell pressure | `/onchain/networks/solana/tokens/{address}/pools`, `/pools/{pool}/trades` |
| Charts | `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` |
| Tokens CoinGecko does not list | `/onchain/simple/networks/solana/token_price/{addresses}` |
| Wallet profit, loss and trades | `/onchain/wallets/{address}/pnl`, `/onchain/networks/solana/wallets/{address}/trades` (worked out from the chain if unavailable) |
| Real-world assets | `/rwas/markets` and the RWA token endpoints |
| What If, all-time highs | `/coins/{id}/market_chart`, `/coins/markets` |
| Live prices (paid plans) | WebSocket `CGSimplePrice` and `OnchainSimpleTokenPrice` |

"Data by CoinGecko API" appears on every screen that shows data.

**Staying inside the plan.** One shared cache serves every user (prices for 60 seconds, holder data for an hour); coin prices are batched into one call; simultaneous requests for the same key share a single upstream call; a per-minute and a per-day call guard keep the plan from being burned; and the last known answer is served, marked stale, if CoinGecko cannot be reached. Phones stop polling when the app is in the background. `GET /v1/usage` (outside production) shows calls per endpoint and calls per active user.

## How it works

```mermaid
flowchart LR
  subgraph Phone
    App["Wandapay app<br/>(Expo / React Native)"]
    Wallet["Your wallet<br/>(Solflare, Seeker wallet)<br/>holds keys, signs"]
    App <--> Wallet
  end
  API["Wandapay API<br/>(Fastify, Fly.io)<br/>keys live here only"]
  CG["CoinGecko API<br/>REST + WebSocket"]
  JUP["Jupiter<br/>swap routes"]
  SOL["Solana mainnet<br/>RPC"]
  FCM["Firebase<br/>push"]
  App --> API
  API --> CG
  API --> JUP
  API --> SOL
  API --> FCM
  App -- "signed transaction" --> SOL
```

1. **The app never holds a key.** It asks the API for data and for _unsigned_ transactions. The Seeker wallet signs.
2. **Every transaction is simulated before you see it.** The API runs it against the chain and refuses anything that would take more from your wallet than quoted, or leave the shop short.
3. **The API is the only place secrets live.** CoinGecko, Jupiter and Firebase credentials stay on the server. The app has none.
4. **Shared caching keeps it cheap.** One answer serves many users.

## Safety and security

| Question | Answer |
| --- | --- |
| Can Wandapay move my funds? | No. It builds transactions; only your wallet can sign them. |
| What is in the APK? | A public API address and cluster. No keys. |
| Is every transaction checked first? | Yes. Simulated server-side, amounts shown before signing. |
| Can the payment service be abused as a relay? | No. It only sends payments it built and checked in the last 5 minutes. |
| Can a shop payment be replayed or spoofed? | A random reference per charge, the full USDC amount to the shop's own account, failed transactions ignored, and one payment settles one charge. |
| What does the fingerprint protect? | The app and sensitive changes (alerts, payout wallet, recurring buys). Not keys. |
| What are the limits? | Slippage at most 5%, quotes last 30 seconds, buy Blinks are capped and only offered for tokens that pass the safety check, costly routes are rate limited. |

Things we say plainly: the safety verdict can be wrong; Genesis perks are cosmetic because the server does not prove wallet ownership; alerts belong to a phone's push token, not an account.

## Run it

Needs Node 22. For Android builds: JDK 17 and the Android SDK.

```bash
npm install
cp .env.example apps/api/.env      # add your CoinGecko key (and the rest, see below)
npm run api                         # API on http://localhost:3000
npm run check                       # lint, format, types and 300+ tests
```

Build and run the app on an emulator or device (it reads the API at `http://10.0.2.2:3000` from an emulator when `API_URL` is unset):

```bash
cd apps/mobile
APP_ENV=prod npx expo prebuild --platform android
cd android && ./gradlew assembleRelease     # apps/mobile/android/app/build/outputs/apk/release/
```

`APP_ENV=dev` builds `com.wandapay.app.dev` on devnet for development. The default build is `com.wandapay.app` on mainnet. Set `API_URL` to your deployed API for a real build and `GOOGLE_SERVICES_FILE` to your Firebase `google-services.json` for push.

### Try it without a wallet

Open a screen directly on an emulator:

```bash
adb shell am start -a android.intent.action.VIEW -d wandapay://token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN
adb shell am start -a android.intent.action.VIEW -d wandapay://whatif/So11111111111111111111111111111111111111112
```

On an emulator you can connect with Solflare, or with Solana Mobile's fakewallet for tests. Keep one wallet installed at a time, or Android shows a chooser and the connection times out.

### Settings (`apps/api/.env`)

| Variable | What it does |
| --- | --- |
| `COINGECKO_API_KEY`, `COINGECKO_PLAN` | Your key, and `demo` or `pro`. Without a key the API uses CoinGecko's public access (not for production). |
| `COINGECKO_CALLS_PER_MINUTE`, `COINGECKO_CALLS_PER_DAY` | Call guards that keep you inside your plan. |
| `COINGECKO_WEBSOCKET` | `true` for live prices (paid plans). |
| `SOLANA_RPC_URL`, `MAINNET_RPC_URL` | Solana nodes. A Helius URL works as is and gives fuller wallet history. |
| `JUPITER_API_KEY` | Optional, for higher swap rate limits. |
| `FCM_SERVICE_ACCOUNT` | Firebase service account JSON on one line, for push alerts. |
| `RECEIPT_AUTHORITY_KEY`, `RECEIPT_TREE`, `PUBLIC_API_URL` | NFT receipts. Run `apps/api/scripts/create-receipt-tree.ts` once. |
| `REDIS_URL` | Optional shared cache. Memory is used without it. |

Never commit real values. `.env` files, keystores and Firebase files are ignored by git.

### Deploy the API

The API runs on [Fly.io](https://fly.io) (`fly.toml`, `apps/api/Dockerfile`). Pushes to the main branch run the checks, build an APK and deploy.

```bash
fly deploy                 # from the repo root
fly secrets set COINGECKO_API_KEY=... FCM_SERVICE_ACCOUNT='...' SOLANA_RPC_URL=...
```

Live API: `https://wandapay-api.fly.dev/health`

<details>
<summary><strong>Troubleshooting</strong></summary>

- **Token pages say "unavailable".** The API is rate limited or has no CoinGecko key. Check `GET /health` and your key, and see `GET /v1/usage` in a dev run.
- **Alerts say push is not set up.** The app needs `google-services.json` at build time and the API needs `FCM_SERVICE_ACCOUNT`. The Firebase app's package name must match the build (`com.wandapay.app`).
- **Wallet connect times out on an emulator.** Two wallets are installed. Remove one.
- **Gradle runs out of memory ("Metaspace").** Raise `org.gradle.jvmargs` in `android/gradle.properties`, for example `-Xmx4g -XX:MaxMetaspaceSize=1g`.
- **No fingerprint prompt.** The phone has no screen lock set. The app can only lock itself when the phone does.
- **Swaps refuse to run.** Swaps run on mainnet builds only. Development builds on devnet can look but not trade.

</details>

## Project structure

```
├── apps/
│   ├── mobile/          Expo app: screens in src/app, features in src/features
│   │                    (token, swap, pay, merchant, rewind, whatif, alerts, widget, lock, legal)
│   └── api/             Fastify API: one folder per service
│                        (coingecko, safety, market, wallet, swap, pay, merchant, receipts,
│                         alerts, rewind, whatif, perks, rwa) and its routes
├── packages/shared/     Types and pure logic used by both: pay requests, swap maths,
│                        Rewind, What If, badges, Blinks
├── brand/               Logos and banners
├── fly.toml             API deployment
└── .github/workflows/   Checks, APK build, API deploy
```

## Honest status

- Tested with unit tests (300+) and on an Android emulator. The next step is more time on real Seeker hardware and cheaper phones, and a pilot with a real shop.
- Receipt images are SVG, which some wallets may not draw.
- Perks, alerts and recurring-buy reminders are tied to a phone, not an account.
- Recurring buys are reminders by design: a wallet cannot sign without you.

## Data and legal

Data by CoinGecko API. The in-app privacy policy and terms of use are in `apps/mobile/src/features/legal/text.ts` and open from the footer of every screen. Nothing in Wandapay is financial advice.
