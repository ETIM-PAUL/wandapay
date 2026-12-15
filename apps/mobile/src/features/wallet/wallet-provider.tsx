// Adapted from the official Solana Mobile expo-kit-minimal template (components/seeker-wallet-provider.tsx).
import {
  type DappIdentity,
  SeekerConnect,
  type SeekerSignInPayload,
  type SeekerSignInResult,
  type StoredAuthorization,
} from '@solana-mobile/seeker-connect-react-native';
import type { Address } from '@solana/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type Client,
  createDefaultClient,
  createSolanaDevnet,
  createSolanaMainnet,
  type SolanaCluster,
} from '@wallet-ui/react-native-kit';
import type { SolanaCluster as WandapayCluster } from '@wandapay/shared';
import { createContext, type PropsWithChildren, useContext, useMemo } from 'react';

export interface WalletAccount {
  address: Address;
  label: string;
}

export interface WalletContextValue {
  /** The connected account, if any. Seeker Connect keeps the session across app restarts. */
  account?: WalletAccount;
  /** True until the saved session has been checked. */
  restoring: boolean;
  chain: string;
  client: Client;
  connect: () => Promise<WalletAccount>;
  disconnect: () => Promise<void>;
  signIn: (payload?: SeekerSignInPayload) => Promise<SeekerSignInResult>;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
  /** Asks the wallet to sign a transaction; nothing is sent. */
  signTransaction: (transaction: Uint8Array) => Promise<Uint8Array>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function useWallet() {
  const value = useContext(WalletContext);
  if (!value) throw new Error('useWallet must be used inside WalletProvider');
  return value;
}

export function solanaCluster(cluster: WandapayCluster, url: string): SolanaCluster {
  return cluster === 'mainnet-beta' ? createSolanaMainnet({ url }) : createSolanaDevnet({ url });
}

export function WalletProvider({
  children,
  cluster,
  identity,
}: PropsWithChildren<{ cluster: SolanaCluster; identity: DappIdentity }>) {
  const chain = cluster.id;
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['wallet-authorization', chain], [chain]);
  const { data: authorization, isPending } = useQuery({
    queryKey,
    queryFn: async () => {
      await SeekerConnect.configure({ chain, identity });
      const restored = await SeekerConnect.restore();
      return restored?.chain === chain ? restored : null;
    },
    staleTime: Infinity,
  });
  const client = useMemo(() => createDefaultClient(cluster), [cluster]);

  const value = useMemo<WalletContextValue>(() => {
    const account = toAccount(authorization);

    async function seeker() {
      await SeekerConnect.configure({ chain, identity });
      return SeekerConnect;
    }

    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, next);
    }

    return {
      account,
      restoring: isPending,
      chain,
      client,
      async connect() {
        const next = await (await seeker()).connect();
        await setAuthorization(next);
        const connected = toAccount(next);
        if (!connected) throw new Error('The wallet connected without sharing an account');
        return connected;
      },
      async disconnect() {
        await (await seeker()).disconnect();
        await setAuthorization(null);
      },
      async signIn(payload) {
        const sdk = await seeker();
        const result = await sdk.signIn(payload);
        await setAuthorization(await sdk.restore());
        return result;
      },
      async signMessage(message) {
        if (!account) throw new Error('Connect a wallet first');
        const [signed] = await (await seeker()).signMessages([account.address], [message]);
        if (!signed) throw new Error('The wallet returned no signature');
        return signed;
      },
      async signTransaction(transaction) {
        if (!account) throw new Error('Connect a wallet first');
        const [signed] = await (await seeker()).signTransactions([transaction]);
        if (!signed) throw new Error('The wallet returned no signed transaction');
        return signed;
      },
    };
  }, [authorization, isPending, chain, client, identity, queryClient, queryKey]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

function toAccount(
  authorization: StoredAuthorization | null | undefined,
): WalletAccount | undefined {
  const account = authorization?.accounts[0];
  return account
    ? { address: account.address as Address, label: account.label ?? account.address }
    : undefined;
}
