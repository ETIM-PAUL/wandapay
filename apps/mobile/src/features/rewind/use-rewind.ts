import { useMutation, useQuery } from '@tanstack/react-query';
import type { RewindPeriod, RewindResponse } from '@wandapay/shared';

import { getPushToken } from '@/features/alerts/use-alerts';
import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { requireIdentity } from '@/features/lock/confirm';
import { useCurrency } from '@/features/currency/currency-provider';

export function useRewind(address: string, period: RewindPeriod) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['rewind', currency, address, period],
    queryFn: () => api.get<RewindResponse>(`/v1/wallets/${address}/rewind?period=${period}`),
    staleTime: 5 * 60_000,
    retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status < 500),
  });
}

/** Lets the server push this wallet's Moments and the Sunday Rewind to this phone. */
export function useTurnOnMoments(address: string) {
  const api = useApi();
  return useMutation({
    mutationFn: async () => {
      await requireIdentity('Confirm to turn on Moments');
      return api.post('/v1/moments/register', {
        deviceToken: await getPushToken(),
        wallet: address,
      });
    },
  });
}
