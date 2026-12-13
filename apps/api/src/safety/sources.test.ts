import { describe, expect, it, vi } from 'vitest';

import { createMintReader, NotATokenError } from './chain';
import { createSwapTester } from './swap';

const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const account = (parsed: unknown) =>
  vi.fn<typeof fetch>(async () =>
    Response.json({ result: { value: parsed ? { data: { parsed } } : null } }),
  );

describe('mint reader', () => {
  it('reads what the creator can still do', async () => {
    const read = createMintReader(
      'https://rpc.example',
      account({
        type: 'mint',
        info: {
          mintAuthority: 'someone',
          freezeAuthority: null,
          extensions: [
            { extension: 'permanentDelegate', state: { delegate: 'someone' } },
            { extension: 'transferHook', state: { programId: null } },
            {
              extension: 'transferFeeConfig',
              state: { newerTransferFee: { transferFeeBasisPoints: 250 } },
            },
          ],
        },
      }),
    );
    expect(await read(MINT)).toEqual({
      canMintMore: true,
      canFreeze: false,
      canSeize: true,
      blocksTransfers: false,
      hasTransferHook: false,
      transferFeePercent: 2.5,
    });
  });

  it('rejects an address that is not a token', async () => {
    const read = createMintReader('https://rpc.example', account(null));
    await expect(read(MINT)).rejects.toThrow(NotATokenError);
  });

  it('answers null when the node cannot be asked', async () => {
    const read = createMintReader(
      'https://rpc.example',
      vi.fn<typeof fetch>(async () => new Response('', { status: 429 })),
    );
    expect(await read(MINT)).toBeNull();
  });
});

describe('swap tester', () => {
  const jupiter = (...answers: [number, object][]) => {
    const queue = [...answers];
    return vi.fn<typeof fetch>(async () => {
      const [status, body] = queue.shift()!;
      return Response.json(body, { status });
    });
  };

  it('measures the loss on buying and selling straight back', async () => {
    const test = createSwapTester({
      fetch: jupiter([200, { outAmount: '5000' }], [200, { outAmount: '95000000' }]),
    });
    expect(await test(MINT, 100)).toEqual({ status: 'ok', lossPercent: expect.closeTo(5) });
  });

  it('tells "cannot sell" from "could not ask"', async () => {
    const noRoute: [number, object] = [400, { errorCode: 'COULD_NOT_FIND_ANY_ROUTE' }];
    const bought: [number, object] = [200, { outAmount: '5000' }];
    expect(await createSwapTester({ fetch: jupiter(bought, noRoute) })(MINT, 100)).toEqual({
      status: 'cannotSell',
    });
    expect(await createSwapTester({ fetch: jupiter(bought, [429, {}]) })(MINT, 100)).toEqual({
      status: 'unknown',
    });
    expect(await createSwapTester({ fetch: jupiter(noRoute) })(MINT, 100)).toEqual({
      status: 'cannotBuy',
    });
  });
});
