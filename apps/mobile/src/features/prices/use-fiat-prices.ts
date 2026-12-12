import { useQuery } from '@tanstack/react-query';
import type { PricesResponse } from '@wandapay/shared';

import { useApi } from '@/features/api/use-api';
import { useCurrency } from '@/features/currency/currency-provider';

/** Prices in the user's currency, by CoinGecko ID or token address. Refreshes every minute. */
export function useFiatPrices({ ids = [], mints = [] }: { ids?: string[]; mints?: string[] }) {
  const api = useApi();
  const { currency } = useCurrency();
  const query = new URLSearchParams();
  if (ids.length > 0) query.set('ids', ids.join(','));
  if (mints.length > 0) query.set('mints', mints.join(','));
  const search = query.toString();

  return useQuery({
    queryKey: ['prices', currency, search],
    queryFn: () => api.get<PricesResponse>(`/v1/prices?${search}`),
    enabled: search !== '',
    refetchInterval: 60_000,
    retry: 1,
  });
}
