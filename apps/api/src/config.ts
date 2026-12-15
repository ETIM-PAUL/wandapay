import {
  type AppEnv,
  parseAppEnv,
  parseCluster,
  PUBLIC_RPC_URL,
  type SolanaCluster,
} from '@wandapay/shared';

import type { CoinGeckoPlan, CoinGeckoSettings } from './coingecko/client';

export interface Config {
  env: AppEnv;
  cluster: SolanaCluster;
  rpcUrl: string;
  /** Token safety is read from mainnet, whatever cluster the wallet uses. */
  mainnetRpcUrl: string;
  jupiterApiKey?: string;
  /** Firebase service account JSON. Without it alerts are stored but no push is sent. */
  fcmServiceAccount?: string;
  /** The Bubblegum tree receipts are minted into, and the key that owns it. Both or neither. */
  receiptTree?: string;
  receiptAuthorityKey?: string;
  /** The API's public address, written into each receipt so wallets can fetch its image. */
  publicApiUrl?: string;
  /** Seconds between alert checks; 0 turns the worker off. */
  alertIntervalSeconds: number;
  port: number;
  version: string;
  coingecko: CoinGeckoSettings & { websocket: boolean };
  redisUrl?: string;
}

const PLANS: CoinGeckoPlan[] = ['keyless', 'demo', 'pro'];
/** CoinGecko's documented limits: keyless about 5 a minute, Demo 100. Paid limits vary by plan. */
const CALLS_PER_MINUTE: Record<CoinGeckoPlan, number> = { keyless: 5, demo: 100, pro: 250 };

export function loadConfig(vars: Record<string, string | undefined>): Config {
  const env = parseAppEnv(vars.APP_ENV);
  const cluster = parseCluster(vars.SOLANA_CLUSTER, env);

  // The public endpoints are rate limited, so production must bring its own.
  if (env === 'prod' && !vars.SOLANA_RPC_URL) {
    throw new Error('SOLANA_RPC_URL is required when APP_ENV=prod');
  }

  const port = Number(vars.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a port number, got "${vars.PORT}"`);
  }

  const rpcUrl = vars.SOLANA_RPC_URL || PUBLIC_RPC_URL[cluster];

  return {
    env,
    cluster,
    rpcUrl,
    mainnetRpcUrl:
      vars.MAINNET_RPC_URL ||
      (cluster === 'mainnet-beta' ? rpcUrl : PUBLIC_RPC_URL['mainnet-beta']),
    jupiterApiKey: vars.JUPITER_API_KEY || undefined,
    fcmServiceAccount: vars.FCM_SERVICE_ACCOUNT || undefined,
    receiptTree: vars.RECEIPT_TREE || undefined,
    receiptAuthorityKey: vars.RECEIPT_AUTHORITY_KEY || undefined,
    publicApiUrl: vars.PUBLIC_API_URL?.replace(/\/$/, '') || undefined,
    alertIntervalSeconds: Number(vars.ALERT_INTERVAL_SECONDS ?? 30),
    port,
    version: vars.GIT_SHA || vars.RENDER_GIT_COMMIT || 'local',
    coingecko: loadCoinGecko(vars, env),
    redisUrl: vars.REDIS_URL || undefined,
  };
}

function loadCoinGecko(vars: Record<string, string | undefined>, env: AppEnv): Config['coingecko'] {
  const apiKey = vars.COINGECKO_API_KEY || undefined;
  const plan = (vars.COINGECKO_PLAN || (apiKey ? 'demo' : 'keyless')) as CoinGeckoPlan;
  if (!PLANS.includes(plan)) {
    throw new Error(`COINGECKO_PLAN must be one of ${PLANS.join(', ')}, got "${plan}"`);
  }
  if (plan !== 'keyless' && !apiKey) {
    throw new Error(`COINGECKO_API_KEY is required when COINGECKO_PLAN=${plan}`);
  }
  // Keyless calls are shared by IP address and not meant for production.
  if (env === 'prod' && plan === 'keyless') {
    throw new Error('COINGECKO_API_KEY is required when APP_ENV=prod');
  }

  const callsPerMinute = Number(vars.COINGECKO_CALLS_PER_MINUTE || CALLS_PER_MINUTE[plan]);
  if (!Number.isInteger(callsPerMinute) || callsPerMinute < 1) {
    throw new Error('COINGECKO_CALLS_PER_MINUTE must be a positive whole number');
  }

  const websocket = vars.COINGECKO_WEBSOCKET === 'true';
  if (websocket && plan !== 'pro') {
    throw new Error('COINGECKO_WEBSOCKET needs a paid plan: set COINGECKO_PLAN=pro');
  }

  // Demo's 10,000 calls a month is about 333 a day. Spending more than that on any day would
  // run the month dry, so by default each day is held to its share; cached answers carry on.
  const dailyText = vars.COINGECKO_CALLS_PER_DAY;
  const callsPerDay = dailyText ? Number(dailyText) : plan === 'demo' ? 330 : undefined;
  if (callsPerDay !== undefined && (!Number.isInteger(callsPerDay) || callsPerDay < 1)) {
    throw new Error('COINGECKO_CALLS_PER_DAY must be a positive whole number');
  }

  return { plan, apiKey, callsPerMinute, callsPerDay, websocket };
}
