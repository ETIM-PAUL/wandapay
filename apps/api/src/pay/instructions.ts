import { USDC_MINT } from '@wandapay/shared';
import {
  AccountRole,
  type Address,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const COMPUTE_BUDGET = 'ComputeBudget111111111111111111111111111111';

/** An instruction the way Jupiter writes it. */
export interface JupiterInstruction {
  programId: string;
  accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
  /** Base64. */
  data: string;
}

export function fromJupiter(instruction: JupiterInstruction): Instruction {
  return {
    programAddress: address(instruction.programId),
    accounts: instruction.accounts.map((account) => ({
      address: address(account.pubkey),
      role: account.isSigner
        ? account.isWritable
          ? AccountRole.WRITABLE_SIGNER
          : AccountRole.READONLY_SIGNER
        : account.isWritable
          ? AccountRole.WRITABLE
          : AccountRole.READONLY,
    })),
    data: new Uint8Array(Buffer.from(instruction.data, 'base64')),
  };
}

/** The wallet's USDC account. */
export async function usdcAccount(owner: string): Promise<Address> {
  const encode = getAddressEncoder();
  const [account] = await getProgramDerivedAddress({
    programAddress: address(ATA_PROGRAM),
    seeds: [
      encode.encode(address(owner)),
      encode.encode(address(TOKEN_PROGRAM)),
      encode.encode(address(USDC_MINT)),
    ],
  });
  return account;
}

/** Makes the shop's USDC account if it has none yet; does nothing if it does. The payer covers the rent. */
export async function createUsdcAccount(payer: string, owner: string): Promise<Instruction> {
  return {
    programAddress: address(ATA_PROGRAM),
    accounts: [
      { address: address(payer), role: AccountRole.WRITABLE_SIGNER },
      { address: await usdcAccount(owner), role: AccountRole.WRITABLE },
      { address: address(owner), role: AccountRole.READONLY },
      { address: address(USDC_MINT), role: AccountRole.READONLY },
      { address: address(SYSTEM_PROGRAM), role: AccountRole.READONLY },
      { address: address(TOKEN_PROGRAM), role: AccountRole.READONLY },
    ],
    data: new Uint8Array([1]),
  };
}

/** Sends exact USDC. The reference accounts let the shop find the payment afterwards. */
export async function transferUsdc(
  from: string,
  to: string,
  units: bigint,
  references: string[],
): Promise<Instruction> {
  const data = new Uint8Array(10);
  data[0] = 12; // TransferChecked
  new DataView(data.buffer).setBigUint64(1, units, true);
  data[9] = 6; // USDC has 6 decimals
  return {
    programAddress: address(TOKEN_PROGRAM),
    accounts: [
      { address: await usdcAccount(from), role: AccountRole.WRITABLE },
      { address: address(USDC_MINT), role: AccountRole.READONLY },
      { address: await usdcAccount(to), role: AccountRole.WRITABLE },
      { address: address(from), role: AccountRole.READONLY_SIGNER },
      ...references.map((reference) => ({
        address: address(reference),
        role: AccountRole.READONLY,
      })),
    ],
    data,
  };
}

export function setComputeUnitLimit(units: number): Instruction {
  const data = new Uint8Array(5);
  data[0] = 2;
  new DataView(data.buffer).setUint32(1, units, true);
  return { programAddress: address(COMPUTE_BUDGET), data };
}

export interface BuildOptions {
  payer: string;
  instructions: Instruction[];
  blockhash: string;
  lastValidBlockHeight: number;
  lookupTables: Record<string, string[]> | null;
}

/** Puts instructions into an unsigned version 0 transaction and returns it as base64. */
export function buildTransaction(options: BuildOptions): string {
  const { payer, instructions, blockhash, lastValidBlockHeight, lookupTables } = options;
  const tables = Object.fromEntries(
    Object.entries(lookupTables ?? {}).map(([table, addresses]) => [
      address(table),
      addresses.map((entry) => address(entry)),
    ]),
  );
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(payer), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        {
          blockhash: blockhash as Parameters<
            typeof setTransactionMessageLifetimeUsingBlockhash
          >[0]['blockhash'],
          lastValidBlockHeight: BigInt(lastValidBlockHeight),
        },
        m,
      ),
    (m) => appendTransactionMessageInstructions(instructions, m),
    (m) => compressTransactionMessageUsingAddressLookupTables(m, tables),
  );
  return getBase64EncodedWireTransaction(compileTransaction(message));
}
