import { DEFAULT_CURRENCY } from '@wandapay/shared';
import { useMemo } from 'react';

import { config } from '@/config';
import { useCurrency } from '@/features/currency/currency-provider';

import { createApiClient } from './api-client';

/** The API client for the current user; every call carries their display currency. */
export function useApi() {
  const { currency } = useCurrency();
  return useMemo(
    () => createApiClient({ baseUrl: config.apiUrl, currency: currency ?? DEFAULT_CURRENCY }),
    [currency],
  );
}
