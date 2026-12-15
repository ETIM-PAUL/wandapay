import { useQuery } from '@tanstack/react-query';
import { CURRENCY_HEADER, type PricesResponse, SOL_COIN_ID } from '@wandapay/shared';

import { useApi } from '@/features/api/use-api';

export const USDC_COIN_ID = 'usd-coin';

/** SOL and USDC priced in the currency on the tag, which may not be the user's own. */
export function useLensPrices(currency: string) {
  const api = useApi();
  return useQuery({
    queryKey: ['lens', currency],
    queryFn: () =>
      api.get<PricesResponse>(`/v1/prices?ids=${SOL_COIN_ID},${USDC_COIN_ID}`, {
        [CURRENCY_HEADER]: currency,
      }),
    refetchInterval: 60_000,
    retry: 1,
  });
}
