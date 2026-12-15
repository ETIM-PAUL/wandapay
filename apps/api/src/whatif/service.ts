import {
  SOL_COIN_ID,
  SOL_MINT,
  type PricePoint,
  type WhatIfDays,
  type WhatIfMode,
  type WhatIfResult,
  whatIfHold,
  whatIfWeekly,
} from '@wandapay/shared';

import type { Cache } from '../cache';
import type { CoinGeckoClient } from '../coingecko/client';
import type { CoinList } from '../tokens/coin-list';

const TTL_SECONDS = 6 * 60 * 60;

export class NoHistory extends Error {}

export function createWhatIfService(options: {
  client: CoinGeckoClient;
  coinList: CoinList;
  cache: Cache;
}) {
  const { client, coinList, cache } = options;
  return {
    /** Daily prices for the last `days`, from CoinGecko's free history. Throws NoHistory when unlisted. */
    async run(input: {
      mint: string;
      mode: WhatIfMode;
      amountUsd: number;
      days: WhatIfDays;
    }): Promise<{ symbol: string; result: WhatIfResult }> {
      const list = await coinList.get();
      const listed = input.mint === SOL_MINT ? null : list.byMint.get(input.mint);
      const coinId = input.mint === SOL_MINT ? SOL_COIN_ID : listed?.coinId;
      if (!coinId) throw new NoHistory('No price history for this token');
      const key = `whatif:${coinId}:${input.days}`;
      let points = await cache.get<PricePoint[]>(key);
      if (!points) {
        const response = await client.get<{ prices: PricePoint[] }>(
          `/coins/${coinId}/market_chart`,
          { vs_currency: 'usd', days: String(input.days), interval: 'daily' },
        );
        points = response.prices;
        await cache.set(key, points, TTL_SECONDS);
      }
      const result =
        input.mode === 'hold'
          ? whatIfHold(points, input.amountUsd)
          : whatIfWeekly(points, input.amountUsd);
      if (!result) throw new NoHistory('Not enough price history for this token');
      return {
        symbol: input.mint === SOL_MINT ? 'SOL' : (listed?.symbol.toUpperCase() ?? '?'),
        result,
      };
    },
  };
}

export type WhatIfService = ReturnType<typeof createWhatIfService>;
