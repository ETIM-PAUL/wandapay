import rateLimit from '@fastify/rate-limit';
import {
  CURRENCY_HEADER,
  DEFAULT_CURRENCY,
  type HealthResponse,
  normalizeCurrencyCode,
} from '@wandapay/shared';
import Fastify from 'fastify';

import { type Cache, memoryCache } from './cache';
import {
  createFcmNotifier,
  parseServiceAccount,
  silentNotifier,
  skipLocalDevices,
} from './alerts/push';
import { createAlertStore } from './alerts/store';
import { createBubblegumMinter, parseAuthorityKey } from './receipts/minter';
import { createReceiptService } from './receipts/service';
import { createChargeStore } from './merchant/store';
import { createChargeWatcher } from './merchant/watcher';
import { createAlertWorker } from './alerts/worker';
import { createCoinGeckoClient } from './coingecko/client';
import { createPriceService } from './coingecko/prices';
import { createPriceStream } from './coingecko/stream';
import { createUsage } from './coingecko/usage';
import type { Config } from './config';
import { createMarketService } from './market/service';
import { createFxRates } from './pricing/fx';
import { createLocalPrices } from './pricing/local-price';
import { alertRoutes } from './routes/alerts';
import { merchantRoutes } from './routes/merchant';
import { payRoutes } from './routes/pay';
import { receiptRoutes } from './routes/receipts';
import { marketRoutes } from './routes/market';
import { priceRoutes } from './routes/prices';
import { rwaRoutes } from './routes/rwa';
import { safetyRoutes } from './routes/safety';
import { swapRoutes } from './routes/swap';
import { walletRoutes } from './routes/wallet';
import { createRewindService } from './rewind/service';
import { createRewindDevices, createRewindWorker } from './rewind/worker';
import { rewindRoutes } from './routes/rewind';
import { createGenesisLookup, createPerksService } from './perks/service';
import { actionRoutes } from './routes/actions';
import { perksRoutes } from './routes/perks';
import { createPlanStore } from './recurring/store';
import { createPlanWorker } from './recurring/worker';
import { whatIfRoutes } from './routes/whatif';
import { createWhatIfService } from './whatif/service';
import { createRwaService } from './rwa/service';
import { createMintReader } from './safety/chain';
import { createSafetyService } from './safety/service';
import { createSwapTester } from './safety/swap';
import { createSwapService } from './swap/service';
import { createIssuedLedger } from './pay/issued';
import { createPayService } from './pay/service';
import { createVerdict } from './safety/verdict';
import { tokenRoutes } from './routes/tokens';
import { createCoinList } from './tokens/coin-list';
import { createTokenResolver } from './tokens/resolver';
import { createWalletApi } from './wallet/coingecko';
import { createRpc } from './wallet/rpc';
import { createWalletService } from './wallet/service';

declare module 'fastify' {
  interface FastifyRequest {
    /** The user's display currency, from the app's currency header. */
    currency: string;
  }
}

export interface AppOptions {
  logger?: boolean;
  cache?: Cache;
  fetch?: typeof fetch;
  /** Requests one phone may make each minute. */
  requestsPerMinute?: number;
  /** Pauses between retries. */
  wait?: (ms: number) => Promise<unknown>;
}

export function buildApp(config: Config, options: AppOptions = {}) {
  // Trust one hop: Render puts a proxy in front, and the rate limit needs the caller's address.
  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: (_address, hop) => hop === 0,
    // No request here is large: a signed transaction is under 2 KB.
    bodyLimit: 64 * 1024,
  });
  const cache = options.cache ?? memoryCache();
  const usage = createUsage();
  const client = createCoinGeckoClient({ ...config.coingecko, usage, fetch: options.fetch });

  const stream =
    config.coingecko.websocket && config.coingecko.apiKey
      ? createPriceStream({
          apiKey: config.coingecko.apiKey,
          onCoinPrice: (id, currency, data) => void prices.recordCoin(id, currency, data),
          onTokenPrice: (mint, data) => void prices.recordToken(mint, data),
          onError: (error) => app.log.warn(error, 'CoinGecko WebSocket'),
        })
      : undefined;
  const prices = createPriceService({
    client,
    cache,
    usage,
    onCoins: stream && ((ids, currency) => stream.followCoins(ids, currency)),
    onTokens: stream && ((mints) => stream.followTokens(mints)),
  });

  const onchain = config.coingecko.plan !== 'keyless';
  const coinList = createCoinList(client, cache);
  const resolver = createTokenResolver({ client, cache, coinList, onchain });
  const fx = createFxRates({ cache, fetch: options.fetch });
  const localPrices = createLocalPrices({ prices, fx, coinList, client, cache, onchain });

  const market = createMarketService({ client, cache, onchain });
  const safety = createSafetyService({
    client,
    cache,
    coinList,
    market,
    readMint: createMintReader(config.mainnetRpcUrl, options.fetch),
    testSwap: createSwapTester({ apiKey: config.jupiterApiKey, fetch: options.fetch }),
    onchain,
  });

  const swaps = createSwapService({
    rpc: createRpc(config.mainnetRpcUrl, options.fetch),
    apiKey: config.jupiterApiKey,
    fetch: options.fetch,
    wait: options.wait,
  });

  const verdict = createVerdict(safety, localPrices);
  const pay = createPayService({
    issued: createIssuedLedger(cache),
    rpc: createRpc(config.mainnetRpcUrl, options.fetch),
    apiKey: config.jupiterApiKey,
    fetch: options.fetch,
    wait: options.wait,
    decimals: (mint) => swaps.decimals(mint),
    usdPrice: async (mint) =>
      (await localPrices.get({ mints: [mint] }, 'USD'))[mint]?.price ?? null,
    fiatToUsd: async (currency, amount) => {
      const { rate } = await localPrices.usdRate(currency);
      return rate > 0 ? amount / rate : null;
    },
  });

  const rwa = createRwaService({ client, cache, onchain });

  const wallets = createWalletService({
    rpc: createRpc(config.mainnetRpcUrl, options.fetch),
    client,
    cache,
    coinList,
    prices: localPrices,
    api: config.coingecko.plan === 'pro' ? createWalletApi(client) : undefined,
    onchain,
    wait: options.wait,
  });

  const account = parseServiceAccount(config.fcmServiceAccount);
  const notifier = skipLocalDevices(
    account ? createFcmNotifier(account, { fetch: options.fetch }) : silentNotifier,
  );
  const alertStore = createAlertStore(cache);
  const alertWorker = createAlertWorker({
    store: alertStore,
    notifier,
    prices: (mints) => prices.tokens(mints),
    liquidity: async (mint) => (await market.summary(mint))?.liquidityUsd ?? null,
    top10: (mint) => safety.top10(mint),
    onError: (error) => app.log.warn(error, 'Alert check'),
  });
  const chargeStore = createChargeStore(cache);
  const chargeWatcher = createChargeWatcher({
    store: chargeStore,
    rpc: createRpc(config.mainnetRpcUrl, options.fetch),
    notifier,
    onError: (error) => app.log.warn(error, 'Charge check'),
  });
  const rewind = createRewindService({ wallets, client, coinList, cache });
  const rewindDevices = createRewindDevices(cache);
  const rewindWorker = createRewindWorker({
    devices: rewindDevices,
    rewind,
    notifier,
    cache,
    onError: (error) => app.log.warn(error, 'Rewind check'),
  });
  const perks = createPerksService(createGenesisLookup(config.mainnetRpcUrl), cache);
  const whatIf = createWhatIfService({ client, coinList, cache });
  const planStore = createPlanStore(cache);
  const planWorker = createPlanWorker({
    store: planStore,
    notifier,
    onError: (error) => app.log.warn(error, 'Recurring buy'),
  });
  const receipts = createReceiptService({
    rpc: createRpc(config.mainnetRpcUrl, options.fetch),
    cache,
    charges: chargeStore,
    minter:
      config.receiptTree && config.receiptAuthorityKey
        ? createBubblegumMinter({
            rpcUrl: config.mainnetRpcUrl,
            authorityKey: parseAuthorityKey(config.receiptAuthorityKey),
            tree: config.receiptTree,
          })
        : null,
    baseUrl: config.publicApiUrl ?? `http://localhost:${config.port}`,
    onError: (error) => app.log.warn(error, 'Receipt'),
  });
  // Started by the server, not here, so tests don't leave a timer running.
  const startAlerts = () => {
    if (!(config.alertIntervalSeconds > 0)) return;
    const timers = [
      setInterval(() => void alertWorker.check(), config.alertIntervalSeconds * 1000),
      // Shops want to see a payment within seconds.
      setInterval(() => void chargeWatcher.check(), 6_000),
      // Moments move slowly: hourly is plenty, and spares the CoinGecko budget.
      setInterval(() => void rewindWorker.check(), 60 * 60 * 1000),
      setInterval(() => void planWorker.check(), 60 * 1000),
    ];
    for (const timer of timers) timer.unref();
    app.addHook('onClose', async () => timers.forEach(clearInterval));
  };

  app.addHook('onClose', async () => {
    stream?.close();
    await cache.close();
  });

  app.decorateRequest('currency', DEFAULT_CURRENCY);
  app.addHook('onRequest', async (request) => {
    if (request.url !== '/health') usage.seen(request.ip);
  });
  app.addHook('onRequest', async (request, reply) => {
    const header = request.headers[CURRENCY_HEADER];
    if (header === undefined) return;
    const currency = normalizeCurrencyCode(header);
    if (!currency) {
      return reply
        .code(400)
        .send({ error: `${CURRENCY_HEADER} must be a 3-letter currency code such as NGN` });
    }
    request.currency = currency;
  });

  // Added before the limiter, so it sees each route's settings first.
  // Routes that call paid services or create records get a tighter limit than reads.
  const TIGHT = [
    ['POST', '/v1/swap/quote'],
    ['POST', '/v1/swap/submit'],
    ['POST', '/v1/pay/quote'],
    ['POST', '/v1/pay/submit'],
    ['POST', '/v1/alerts'],
    ['POST', '/v1/merchant/charges'],
    ['POST', '/v1/recurring'],
    ['POST', '/v1/moments/register'],
    ['POST', '/v1/actions/pay'],
    ['POST', '/v1/actions/buy'],
  ];
  app.addHook('onRoute', (route) => {
    const methods = [route.method].flat();
    if (TIGHT.some(([method, url]) => methods.includes(method as never) && route.url === url)) {
      route.config = { ...route.config, rateLimit: { max: 20, timeWindow: 60_000 } };
    }
  });

  // Routes go inside a plugin registered after the limiter, so the limit applies to them.
  app.register(rateLimit, { max: options.requestsPerMinute ?? 120, timeWindow: 60_000 });
  app.register(async (routes) => {
    routes.get('/health', { config: { rateLimit: false } }, (): HealthResponse => ({
      status: 'ok',
      env: config.env,
      cluster: config.cluster,
      version: config.version,
    }));

    priceRoutes(routes, localPrices);
    tokenRoutes(routes, resolver);
    marketRoutes(routes, market, localPrices);
    safetyRoutes(routes, safety, localPrices);
    walletRoutes(routes, wallets, localPrices);
    rwaRoutes(routes, rwa, localPrices);
    swapRoutes(routes, swaps, verdict, localPrices);
    payRoutes(routes, pay, verdict, wallets, market, localPrices, (signature) => {
      // Minted in the background: the payer's result screen never waits for it.
      void receipts.issue(signature).catch((error: unknown) => app.log.warn(error, 'Receipt'));
    });
    receiptRoutes(routes, receipts, config.publicApiUrl ?? `http://localhost:${config.port}`);
    alertRoutes(routes, alertStore, notifier);
    merchantRoutes(routes, chargeStore, localPrices, notifier);
    rewindRoutes(routes, rewind, rewindDevices, localPrices);
    whatIfRoutes(routes, whatIf, planStore, localPrices, notifier);
    perksRoutes(routes, perks);
    actionRoutes(
      routes,
      swaps,
      pay,
      verdict,
      config.publicApiUrl ?? `http://localhost:${config.port}`,
    );

    if (config.env !== 'prod') routes.get('/v1/usage', () => usage.snapshot());
  });

  return Object.assign(app, { startAlerts, alertWorker });
}
