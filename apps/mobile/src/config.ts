import { parseAppEnv, parseCluster, PUBLIC_RPC_URL } from '@wandapay/shared';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  appEnv?: string;
  apiUrl?: string;
  dappUri?: string;
};

const env = parseAppEnv(extra.appEnv);
const cluster = parseCluster(undefined, env);

export const config = {
  env,
  cluster,
  rpcUrl: PUBLIC_RPC_URL[cluster],
  apiUrl: extra.apiUrl ?? '',
  identity: { name: 'Wandapay', uri: extra.dappUri ?? 'https://wandapay.app', icon: 'favicon.ico' },
};
