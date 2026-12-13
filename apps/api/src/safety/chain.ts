import type { MintFacts } from './assess';

interface Extension {
  extension: string;
  state?: {
    delegate?: string | null;
    programId?: string | null;
    accountState?: string;
    paused?: boolean;
    newerTransferFee?: { transferFeeBasisPoints?: number };
  };
}

interface AccountResponse {
  result?: {
    value: {
      data: {
        parsed?: {
          type?: string;
          info?: {
            mintAuthority?: string | null;
            freezeAuthority?: string | null;
            extensions?: Extension[];
          };
        };
      };
    } | null;
  };
  error?: { message?: string };
}

/** The address holds no token on Solana. */
export class NotATokenError extends Error {
  constructor() {
    super('There is no token at that address');
  }
}

/** Reads a mint account from a mainnet RPC node. Null when the node can't be asked. */
export function createMintReader(rpcUrl: string, doFetch: typeof fetch = fetch) {
  return async function readMint(mint: string): Promise<MintFacts | null> {
    let body: AccountResponse;
    try {
      const response = await doFetch(rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getAccountInfo',
          params: [mint, { encoding: 'jsonParsed' }],
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return null;
      body = (await response.json()) as AccountResponse;
    } catch {
      return null;
    }
    if (!body.result) return null;
    const parsed = body.result.value?.data.parsed;
    if (parsed?.type !== 'mint' || !parsed.info) throw new NotATokenError();

    const { mintAuthority, freezeAuthority, extensions = [] } = parsed.info;
    const state = (name: string) => extensions.find((entry) => entry.extension === name)?.state;
    return {
      canMintMore: !!mintAuthority,
      canFreeze: !!freezeAuthority,
      canSeize: !!state('permanentDelegate')?.delegate,
      blocksTransfers:
        extensions.some((entry) => entry.extension === 'nonTransferable') ||
        state('defaultAccountState')?.accountState === 'frozen' ||
        state('pausableConfig')?.paused === true,
      hasTransferHook: !!state('transferHook')?.programId,
      transferFeePercent:
        (state('transferFeeConfig')?.newerTransferFee?.transferFeeBasisPoints ?? 0) / 100,
    };
  };
}
