import { mintV1, mplBubblegum } from '@metaplex-foundation/mpl-bubblegum';
import { keypairIdentity, none, publicKey } from '@metaplex-foundation/umi';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { base58 } from '@metaplex-foundation/umi/serializers';

import type { Minter } from './service';

/** Reads a keypair written as solana-keygen does: a JSON list of 64 numbers. */
export function parseAuthorityKey(raw: string): Uint8Array {
  let bytes: unknown;
  try {
    bytes = JSON.parse(raw);
  } catch {
    throw new Error('RECEIPT_AUTHORITY_KEY must be a JSON list of 64 numbers');
  }
  if (!Array.isArray(bytes) || bytes.length !== 64 || bytes.some((n) => !Number.isInteger(n))) {
    throw new Error('RECEIPT_AUTHORITY_KEY must be a JSON list of 64 numbers');
  }
  return Uint8Array.from(bytes as number[]);
}

/** Mints compressed NFT receipts into one Merkle tree. The authority pays the tiny network fee. */
export function createBubblegumMinter(options: {
  rpcUrl: string;
  authorityKey: Uint8Array;
  tree: string;
}): Minter {
  const umi = createUmi(options.rpcUrl).use(mplBubblegum());
  umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(options.authorityKey)));
  const merkleTree = publicKey(options.tree);

  return {
    async mint(owner, name, uri) {
      const result = await mintV1(umi, {
        leafOwner: publicKey(owner),
        merkleTree,
        metadata: {
          name,
          symbol: 'WPAY',
          uri,
          sellerFeeBasisPoints: 0,
          collection: none(),
          creators: [],
        },
      }).sendAndConfirm(umi);
      return base58.deserialize(result.signature)[0];
    },
  };
}
