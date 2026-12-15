import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Charge, ChargesResponse, CreateChargeRequest } from '@wandapay/shared';

import { getPushToken } from '@/features/alerts/use-alerts';
import { useApi } from '@/features/api/use-api';

const DEVICE_HEADER = 'x-device-token';

/** This shop's charges. Checked every few seconds so a payment shows up as it lands. */
export function useCharges() {
  const api = useApi();
  return useQuery({
    queryKey: ['charges'],
    queryFn: async () =>
      api.get<ChargesResponse>('/v1/merchant/charges', { [DEVICE_HEADER]: await getPushToken() }),
    refetchInterval: 4_000,
    retry: false,
  });
}

export function useCreateCharge() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (charge: Omit<CreateChargeRequest, 'deviceToken'>) =>
      api.post<Charge>('/v1/merchant/charges', { ...charge, deviceToken: await getPushToken() }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['charges'] }),
  });
}
