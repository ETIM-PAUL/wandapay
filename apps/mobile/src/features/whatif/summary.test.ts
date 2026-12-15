import { describe, expect, it } from 'vitest';

import type { WhatIfResponse } from '../../../../../packages/shared/src/whatif';
import { describeWhatIf } from './summary';

const data = (mode: 'hold' | 'weekly'): WhatIfResponse => ({
  currency: 'NGN',
  rate: 1500,
  approximate: false,
  mint: 'x',
  symbol: 'SOL',
  days: 365,
  attribution: 'Data by CoinGecko API',
  result: {
    mode,
    investedUsd: mode === 'hold' ? 10 : 20,
    valueUsd: 25,
    gainUsd: mode === 'hold' ? 15 : 5,
    gainPercent: mode === 'hold' ? 150 : 25,
    buys: 2,
    from: '',
    to: '',
  },
});

describe('describeWhatIf', () => {
  it('describes holding in naira', () => {
    const text = describeWhatIf(data('hold'), 'NGN');
    expect(text).toContain('₦15,000');
    expect(text).toContain('worth ₦37,500 now');
    expect(text).toContain('150%');
  });
  it('describes a weekly saving', () => {
    expect(describeWhatIf(data('weekly'), 'NGN')).toContain('every week');
  });
});
