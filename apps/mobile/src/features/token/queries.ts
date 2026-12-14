import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type {
  ChartRange,
  ChartResponse,
  MarketResponse,
  ResolveResponse,
  SafetyResponse,
} from '@wandapay/shared';

import { ApiError } from '@/features/api/api-client';
import { useApi } from '@/features/api/use-api';
import { useCurrency } from '@/features/currency/currency-provider';

/** Worth one more try when CoinGecko was busy, but not when the answer is simply "none". */
const retry = (failures: number, error: Error) =>
  failures < 1 && !(error instanceof ApiError && error.status < 500);

export function useToken(mint: string) {
  const api = useApi();
  return useQuery({
    queryKey: ['token', mint],
    queryFn: () => api.get<ResolveResponse>(`/v1/tokens/resolve?q=${mint}`),
    staleTime: 10 * 60_000,
    retry,
  });
}

export function useSafety(mint: string) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['safety', currency, mint],
    queryFn: () => api.get<SafetyResponse>(`/v1/tokens/${mint}/safety`),
    staleTime: 60_000,
    retry,
  });
}

export function useMarket(mint: string) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['market', currency, mint],
    queryFn: () => api.get<MarketResponse>(`/v1/tokens/${mint}/market`),
    staleTime: 60_000,
    retry,
  });
}

export function useChart(mint: string, range: ChartRange) {
  const api = useApi();
  const { currency } = useCurrency();
  return useQuery({
    queryKey: ['chart', currency, mint, range],
    queryFn: () => api.get<ChartResponse>(`/v1/tokens/${mint}/chart?range=${range}`),
    staleTime: 60_000,
    // Keeps the old line on screen while another range loads.
    placeholderData: keepPreviousData,
    retry,
  });
}
