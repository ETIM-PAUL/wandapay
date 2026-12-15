import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token';
import { GENESIS_PERKS, type PerksResponse } from '@wandapay/shared';
import { address, createSolanaRpc } from '@solana/kit';

import type { Cache } from '../cache';

const TTL_SECONDS = 10 * 60;

export type GenesisLookup = (owner: string) => Promise<number[]>;

/** The member numbers of the Seeker Genesis Tokens a wallet holds, read from mainnet. */
export function createGenesisLookup(rpcUrl: string): GenesisLookup {
  const rpc = createSolanaRpc(rpcUrl);
  return async (owner) => {
    const tokens = await getSeekerGenesisTokens(rpc, address(owner));
    return tokens.map((token) => Number(token.memberNumber));
  };
}

export class PerksUnavailable extends Error {}

/**
 * Perks come from the chain, never from the phone. A failed read is an error, not "no token":
 * the wallet's owner must not lose perks to a network blip.
 */
export function createPerksService(lookup: GenesisLookup, cache: Cache) {
  return {
    async forWallet(owner: string): Promise<PerksResponse> {
      const key = `perks:${owner}`;
      let members = await cache.get<number[]>(key);
      if (!members) {
        try {
          members = await lookup(owner);
        } catch {
          throw new PerksUnavailable('We could not read the chain');
        }
        await cache.set(key, members, TTL_SECONDS);
      }
      return {
        address: owner,
        genesis: members.length > 0,
        members,
        perks: members.length > 0 ? [...GENESIS_PERKS] : [],
      };
    },
  };
}

export type PerksService = ReturnType<typeof createPerksService>;
