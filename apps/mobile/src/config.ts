import { parseAppEnv, parseCluster, PUBLIC_RPC_URL } from '@wandapay/shared';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  appEnv?: string;
  solanaCluster?: string;
  apiUrl?: string;
  dappUri?: string;
};

const env = parseAppEnv(extra.appEnv);
const cluster = parseCluster(extra.solanaCluster || undefined, env);

export const config = {
  env,
  cluster,
  rpcUrl: PUBLIC_RPC_URL[cluster],
  apiUrl: extra.apiUrl ?? '',
  /** The app's own link scheme, which differs per environment. */
  scheme: [Constants.expoConfig?.scheme].flat()[0] ?? 'wandapay',
  identity: { name: 'Wandapay', uri: extra.dappUri ?? 'https://wandapay.app', icon: 'favicon.ico' },
};
