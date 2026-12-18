# Wandapay

**Spend, check and grow your crypto in your own currency. Scan a code, see it in naira, pay a shop in seconds.**

![Wandapay](brand/x-banner.png)

Wandapay is an Android wallet companion for the Solana Seeker. It reads prices, safety signals, liquidity and wallet history from the CoinGecko API, shows everything in the user's own currency (naira, cedi, shilling, dollar and more), and turns that into things people actually do: check a token before buying it, pay a shop with any token they hold, take payments as a shop, and look back on their week.

It never holds money and never sees a private key. Your wallet app signs every transaction.

`Solana mainnet` · `Android + Seeker Connect (Mobile Wallet Adapter)` · `CoinGecko API (REST + WebSocket)` · `Jupiter swaps` · `Solana Pay` · `Expo + Fastify` · `TypeScript`

Built for the CoinGecko × Superteam **Long Tail** hackathon, Seeker Mobile Apps track.

**▶ [Watch the demo video](https://drive.google.com/file/d/1LtCG4uCgu9qh1x8ShGYcfep7OJv-cGj5/view?usp=sharing)** · **[Download the APK](https://github.com/ETIM-PAUL/wandapay/releases/latest/download/wandapay.apk)** · **[Website](https://etim-paul.github.io/wandapay/)**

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

## Screenshots

From the release build on an Android emulator, with a real wallet connected, mainnet data and the app's own currency.

<table>
  <tr>
    <td align="center"><img src="screenshots/home.png" width="200" alt="Home: total balance in naira, today's change, and the tokens you hold" /><br /><sub><b>Home</b>: your balance in naira and what moved today</sub></td>
    <td align="center"><img src="screenshots/markets.png" width="200" alt="Markets: search, stocks and real assets, alerts" /><br /><sub><b>Markets</b>: search, real assets, alerts</sub></td>
    <td align="center"><img src="screenshots/token.png" width="200" alt="Token page with price in naira and the safety verdict" /><br /><sub><b>Token</b>: price in naira and the safety verdict</sub></td>
    <td align="center"><img src="screenshots/token-safety.png" width="200" alt="Token page: alerts, price chart and liquidity" /><br /><sub><b>Token, lower down</b>: alerts, chart, liquidity</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="screenshots/pay.png" width="200" alt="Pay: scan or tap to pay a shop" /><br /><sub><b>Pay</b>: scan or tap a shop's code</sub></td>
    <td align="center"><img src="screenshots/shop.png" width="200" alt="Shop: create a charge in naira, payout wallet and loyalty" /><br /><sub><b>Shop</b>: charge in naira, loyalty, payout wallet</sub></td>
    <td align="center"><img src="screenshots/rewind.png" width="200" alt="Rewind: weekly recap cards, trader badges, Moments" /><br /><sub><b>Rewind</b>: weekly recap, badges, Moments</sub></td>
    <td align="center"><img src="screenshots/whatif.png" width="200" alt="What If: saving a fixed amount weekly, and Start it now" /><br /><sub><b>What If</b>: "if you had saved weekly", Start it now</sub></td>
  </tr>
</table>

## Every screen, in detail

The app has five tabs (Home, Markets, Rewind, Pay, Shop) and a **Scan** button at the top right of each one. Every screen ends with "Data by CoinGecko API. Not financial advice." and links to the privacy policy and terms.

### Onboarding
- Picks your display currency from your SIM card, network or region, and shows the guess so you can change it. Supports 30+ currencies including NGN, GHS, KES, ZAR, EGP, XOF, USD, EUR and GBP.
- The currency is sent to the API with every request, so every price and total arrives already converted.

### Home
- Total balance, 24 hour change and profit and loss in your currency, with a per-token list (balance, value, 24 hour move).
- Today's buys and sells, and profit from sales against what you still hold.
- A **Seeker Genesis** perks card, shown only to holders of the Genesis Token.
- **Connect wallet** through Seeker Connect. The screen lock or fingerprint can lock the app when it opens and after a few minutes in the background.
- Home-screen widgets: **Balance** (spendable SOL and dollar coins, total, top mover, Scan button) and **Sales** (today's takings for shops).

### Scan
- Camera reads QR codes. A token QR opens the token page; a Solana Pay QR opens the pay screen.
- **Price Lens** reads a price tag in the camera and shows it in SOL or USDC.
- **Tap**: reads an NFC sticker holding a payment link.
- You can also paste an address, ticker, CoinGecko ID, token link or Solana Pay link.

### Token page
- Price in your currency, 24 hour move, chart (1 day, 1 week, 1 month, 1 year), liquidity, volume, pool count and age, recent buy and sell pressure.
- **Safety verdict** (safe, caution, risky) with plain reasons and the line "A guide, not financial advice."
- **Buy** and **Sell**, **What if you had bought**, **Share a buy link** (Blink), and **price alerts**.

### Swap
- Buy or sell with SOL or USDC. Review card: what you pay, what you receive, the minimum you receive, network cost, slippage, price impact and a 30 second countdown.
- Slippage choices 0.5%, 1% and 3% (limit 5%). Risky or unchecked tokens need an extra confirmation switch before a buy.
- Swaps run on mainnet builds only.

### Pay (scan or tap to pay a shop)
- Shows what the shop asks for, in the shop's currency and in USDC.
- Offers the tokens you hold, best first, with the reason ("covers it with room to spare, deep liquidity, up 6% today"). USDC pays with no swap.
- One transaction swaps if needed and pays the exact amount. You see what you spend, what the shop receives, the spare change and the network cost, then sign in your wallet.
- A receipt NFT and loyalty stamp follow in the background.

### Shop
- Enter a name and a price in your currency. Wandapay creates a Solana Pay charge for the right amount of USDC.
- **Charge screen**: a QR code, live status (waiting, paid), the transaction, **Write to an NFC sticker** and **Share as a Blink**.
- **Loyalty**: off, every 5th or every 10th purchase earns a reward.
- **Payout wallet**: where payments go. Changing it asks for your fingerprint.
- Sales list and today's total, with a push for every payment.

### Rewind
- Swipeable cards on soft fields: your week, trades and volume, best move, profit and loss, favourite token.
- In December, a **Crypto Wrapped** switch for the year edition.
- **Trader badges**: Diamond Hands, Dip Sniper, Stablecoin Saver, Quick Flipper, Explorer, plus Seeker Genesis.
- **Moments**: all-time high, up 50% since you bought, one-year anniversary. **Turn on Moments** registers the phone for pushes, including "Your Weekly Rewind is ready" on Sunday evenings.
- **Share** a recap as text that credits CoinGecko.

### What If
- Pick "saved weekly" or "bought once", 90, 180 or 365 days, and an amount in your currency. The answer is one sentence with the value now and the gain or loss.
- **Start it now**: daily, weekly, 14 or 30 day reminders. Each reminder opens the buy screen ready to review. Stop a plan any time.

### Alerts
- Price above or below, liquidity below, top-10 holders above. Up to 20 per phone. Push when one fires. Adding or deleting asks for your fingerprint.

### Markets and real assets
- Search by name or ticker, or paste an address or link.
- **Real assets**: tokenized stocks, funds, treasuries and gold on Solana, each with its premium or discount to the real asset and its liquidity.

### Privacy policy and terms
- Plain-language policy and terms inside the app, reached from every footer.

## API reference

All routes return JSON, accept `x-wandapay-currency` (for example `NGN`) and are rate limited.

| Route | What it does |
| --- | --- |
| `GET /health` | Status, environment, cluster, version |
| `GET /v1/prices` | Prices for coins (`ids`) and tokens (`mints`) in the requested currency |
| `GET /v1/tokens/resolve` | Turns an address, ticker, ID or link into one token record |
| `GET /v1/tokens/:mint/market` | Liquidity, volume, pools, activity |
| `GET /v1/tokens/:mint/chart` | Candles for 1D, 1W, 1M, 1Y |
| `GET /v1/tokens/:mint/safety` | Safe, caution or risky with reasons |
| `GET /v1/tokens/:mint/whatif` | What If result (hold or weekly) |
| `GET /v1/wallets/:address` | Holdings, value, profit and loss |
| `GET /v1/wallets/:address/trades` | Trade history |
| `GET /v1/wallets/:address/rewind` | Weekly or yearly recap, Moments, badges |
| `GET /v1/rwa` | Tokenized real-world assets |
| `POST /v1/swap/quote`, `/v1/swap/submit` | Simulated swap quote, then send the signed swap |
| `GET /v1/pay/options`, `POST /v1/pay/quote`, `/v1/pay/submit` | Payment options, simulated payment, send the signed payment |
| `GET`, `POST`, `DELETE /v1/alerts` | Price, liquidity and holder alerts |
| `POST`, `GET /v1/merchant/charges` | Create and list shop charges |
| `GET /v1/receipts/:signature.json` and `.svg` | NFT receipt metadata and image |
| `POST /v1/moments/register` | Register a phone for Moments and the Sunday Rewind |
| `POST`, `GET`, `DELETE /v1/recurring` | Recurring-buy reminders |
| `GET /v1/perks/:address` | Seeker Genesis Token perks |
| `GET`, `POST /v1/actions/pay` and `/v1/actions/buy` | Solana Actions (Blinks) |
| `GET /v1/usage` | CoinGecko calls and cache use (not in production) |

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

- Tested with unit tests (300+) and on an Android emulator and an Android device. The next step is more time on real Seeker hardware and cheaper phones, and a pilot with a real shop.
- Receipt images are SVG, which some wallets may not draw.
- Perks, alerts and recurring-buy reminders are tied to a phone, not an account.
- Recurring buys are reminders by design: a wallet cannot sign without you.

## Data and legal

Data by CoinGecko API. The in-app privacy policy and terms of use are in `apps/mobile/src/features/legal/text.ts` and open from the footer of every screen. Nothing in Wandapay is financial advice.
