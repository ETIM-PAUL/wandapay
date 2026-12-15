import { describe, expect, it } from 'vitest';

import { qrMatrix, qrPath } from './qr';

describe('qr code', () => {
  it('makes a square grid with the three corner markers', () => {
    const matrix = qrMatrix('solana:Grr9WnZdcetQywtFXog81UhqmnJyvFhb4AT3ipw44mZP?amount=1');
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    const last = matrix.length - 1;
    // Each finder pattern has a dark corner.
    expect([matrix[0]![0], matrix[0]![last], matrix[last]![0]]).toEqual([true, true, true]);
  });

  it('draws only the dark squares', () => {
    expect(
      qrPath([
        [true, false],
        [false, true],
      ]),
    ).toBe('M0 0h1v1h-1zM1 1h1v1h-1z');
  });
});
