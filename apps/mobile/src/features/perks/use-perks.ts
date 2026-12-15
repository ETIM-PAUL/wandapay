import { useQuery } from '@tanstack/react-query';
import type { PerksResponse } from '@wandapay/shared';

import { useApi } from '@/features/api/use-api';

/** Seeker Genesis Token perks, read from the chain by the server. */
export function usePerks(address: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ['perks', address],
    queryFn: () => api.get<PerksResponse>(`/v1/perks/${address}`),
    enabled: Boolean(address),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
