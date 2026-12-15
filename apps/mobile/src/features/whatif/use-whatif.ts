import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreatePlanRequest,
  PlansResponse,
  RecurringPlan,
  WhatIfDays,
  WhatIfMode,
  WhatIfResponse,
} from '@wandapay/shared';

import { getPushToken } from '@/features/alerts/use-alerts';
import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { requireIdentity } from '@/features/lock/confirm';
import { useCurrency } from '@/features/currency/currency-provider';

export function useWhatIf(
  mint: string,
  input: { mode: WhatIfMode; amount: number; days: WhatIfDays },
) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['whatif', currency, mint, input],
    queryFn: () =>
      api.get<WhatIfResponse>(
        `/v1/tokens/${mint}/whatif?mode=${input.mode}&amount=${input.amount}&days=${input.days}`,
      ),
    enabled: input.amount > 0,
    staleTime: 5 * 60_000,
    retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status < 500),
  });
}

export function usePlans() {
  const api = useApi();
  return useQuery({
    queryKey: ['plans'],
    queryFn: async () =>
      api.get<PlansResponse>('/v1/recurring', { 'x-device-token': await getPushToken() }),
    retry: false,
  });
}

export function useStartPlan() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (plan: Omit<CreatePlanRequest, 'deviceToken'>) => {
      await requireIdentity('Confirm to start this recurring buy');
      return api.post<RecurringPlan>('/v1/recurring', {
        ...plan,
        deviceToken: await getPushToken(),
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  });
}

export function useStopPlan() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await requireIdentity('Confirm to stop this recurring buy');
      return api.delete(`/v1/recurring/${id}`, { 'x-device-token': await getPushToken() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans'] }),
  });
}
