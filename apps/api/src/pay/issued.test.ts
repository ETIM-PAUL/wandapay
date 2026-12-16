import { type Instruction, address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { buildTransaction, setComputeUnitLimit, transferUsdc } from './instructions';
import { messageFingerprint } from './issued';

const PAYER = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';
const SHOP = 'J7WZkRnn3jjtLQXz1N5R8Eu7EHg6A8bimvFf5CENbBss';
const REFERENCE = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const program = (id: string, data: number[]): Instruction => ({
  programAddress: address(id),
  data: new Uint8Array(data),
});
const priorityFee = program(
  'ComputeBudget111111111111111111111111111111',
  [3, 9, 0, 0, 0, 0, 0, 0, 0],
);
const guard = program('L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95', [1, 2, 3]);
const other = program('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', [1]);

async function payment(
  changes: { units?: bigint; to?: string; blockhash?: string; extra?: Instruction[] } = {},
) {
  const transfer = await transferUsdc(PAYER, changes.to ?? SHOP, changes.units ?? 1_000_000n, [
    REFERENCE,
  ]);
  return buildTransaction({
    payer: PAYER,
    instructions: [setComputeUnitLimit(100_000), transfer, ...(changes.extra ?? [])],
    blockhash: changes.blockhash ?? '11111111111111111111111111111111',
    lastValidBlockHeight: 1,
    lookupTables: null,
  });
}

describe('issued payment fingerprint', () => {
  it('still matches after a wallet adds a priority fee, guard checks or a new blockhash', async () => {
    const issued = messageFingerprint(await payment());
    expect(issued).not.toBeNull();
    const signed = await payment({ extra: [priorityFee, guard], blockhash: SHOP });
    expect(messageFingerprint(signed)).toBe(issued);
  });

  it('does not match a changed amount, recipient or an added instruction', async () => {
    const issued = messageFingerprint(await payment());
    for (const changed of [{ units: 2_000_000n }, { to: PAYER }, { extra: [other] }]) {
      expect(messageFingerprint(await payment(changed))).not.toBe(issued);
    }
  });
});
