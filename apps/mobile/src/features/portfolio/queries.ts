import { useQuery } from '@tanstack/react-query';
import type { WalletResponse, WalletTradesResponse } from '@wandapay/shared';

import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { useCurrency } from '@/features/currency/currency-provider';

/** A long history arrives over several requests, so ask again soon until it is all there. */
const interval = (complete: boolean | undefined) => (complete === false ? 15_000 : 60_000);

const retry = (failures: number, error: Error) =>
  failures < 1 && !(error instanceof ApiError && error.status < 500);

export function usePortfolio(address: string) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['wallet', currency, address],
    queryFn: () => api.get<WalletResponse>(`/v1/wallets/${address}`),
    refetchInterval: (query) => interval(query.state.data?.pnl?.complete),
    retry,
  });
}

/** `enabled` waits for the portfolio, so the two do not both load the history at once. */
export function useTrades(address: string, enabled: boolean) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['trades', currency, address],
    queryFn: () => api.get<WalletTradesResponse>(`/v1/wallets/${address}/trades`),
    enabled,
    refetchInterval: (query) => interval(query.state.data?.complete),
    retry,
  });
}
