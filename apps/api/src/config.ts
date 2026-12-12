import {
  type AppEnv,
  parseAppEnv,
  parseCluster,
  PUBLIC_RPC_URL,
  type SolanaCluster,
} from '@wandapay/shared';

export interface Config {
  env: AppEnv;
  cluster: SolanaCluster;
  rpcUrl: string;
  port: number;
  version: string;
}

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

  return {
    env,
    cluster,
    rpcUrl: vars.SOLANA_RPC_URL || PUBLIC_RPC_URL[cluster],
    port,
    version: vars.RENDER_GIT_COMMIT || 'local',
  };
}
