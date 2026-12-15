// Makes the Merkle tree receipts are minted into. Run once, with the receipt authority funded:
//   RECEIPT_AUTHORITY_KEY='[...64 numbers...]' SOLANA_RPC_URL=<rpc> npx tsx scripts/create-receipt-tree.ts
// A tree for about 16,000 receipts costs roughly 0.34 SOL; a deeper one costs more (see DEPTH).
import { createTree, mplBubblegum } from '@metaplex-foundation/mpl-bubblegum';
import { generateSigner, keypairIdentity } from '@metaplex-foundation/umi';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';

import { parseAuthorityKey } from '../src/receipts/minter';

const key = process.env.RECEIPT_AUTHORITY_KEY;
const rpc = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
const depth = Number(process.env.DEPTH ?? 14);
if (!key) throw new Error('Set RECEIPT_AUTHORITY_KEY');

const umi = createUmi(rpc).use(mplBubblegum());
umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(parseAuthorityKey(key))));
const tree = generateSigner(umi);
await (
  await createTree(umi, { merkleTree: tree, maxDepth: depth, maxBufferSize: 64 })
).sendAndConfirm(umi);
console.log(`Tree ready: set RECEIPT_TREE=${tree.publicKey}`);
