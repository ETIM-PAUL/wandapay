export const APP_ENVS = ['dev', 'staging', 'prod'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

export const SOLANA_CLUSTERS = ['devnet', 'mainnet-beta'] as const;
export type SolanaCluster = (typeof SOLANA_CLUSTERS)[number];

export const DEFAULT_CLUSTER: Record<AppEnv, SolanaCluster> = {
  dev: 'devnet',
  staging: 'devnet',
  prod: 'mainnet-beta',
};

/** Keyless public endpoints. Keyed RPC URLs belong on the API server only. */
export const PUBLIC_RPC_URL: Record<SolanaCluster, string> = {
  devnet: 'https://api.devnet.solana.com',
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
};

export function parseAppEnv(value: string | undefined): AppEnv {
  return parseOneOf('APP_ENV', value, APP_ENVS, 'prod');
}

export function parseCluster(value: string | undefined, appEnv: AppEnv): SolanaCluster {
  return parseOneOf('SOLANA_CLUSTER', value, SOLANA_CLUSTERS, DEFAULT_CLUSTER[appEnv]);
}

function parseOneOf<T extends string>(
  name: string,
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  if (!value) return fallback;
  const match = allowed.find((option) => option === value);
  if (!match) throw new Error(`${name} must be one of ${allowed.join(', ')}, got "${value}"`);
  return match;
}

/** The app sends the user's display currency (ISO 4217, for example NGN) on every API call. */
export const CURRENCY_HEADER = 'x-wandapay-currency';
export const DEFAULT_CURRENCY = 'USD';

/** Uppercases a 3-letter currency code, or returns undefined when the value is not one. */
export function normalizeCurrencyCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : undefined;
}

export interface HealthResponse {
  status: 'ok';
  env: AppEnv;
  cluster: SolanaCluster;
  /** Git commit the server was built from, or "local". */
  version: string;
}

export * from './prices';
export * from './tokens';
export * from './market';
export * from './safety';
export * from './wallet';
export * from './rwa';
export * from './swap';
export * from './alerts';
export * from './scan';
export * from './pay';
export * from './merchant';
export * from './rewind';
export * from './badges';
export * from './whatif';
export * from './recurring';
export * from './actions';
