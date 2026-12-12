import { useQuery } from '@tanstack/react-query';
import { PRICE_ATTRIBUTION, type PricesResponse, SOL_COIN_ID } from '@wandapay/shared';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { useApi } from '@/features/api/use-api';
import { useCurrency } from '@/features/currency/currency-provider';
import { colors } from '@/theme';

import { formatChange, formatMoney } from './format';

export function SolPriceCard() {
  const api = useApi();
  const { currency } = useCurrency();
  const query = useQuery({
    queryKey: ['prices', SOL_COIN_ID, currency],
    queryFn: () => api.get<PricesResponse>(`/v1/prices?ids=${SOL_COIN_ID}`),
    refetchInterval: 60_000,
    retry: 1,
  });
  const sol = query.data?.prices[SOL_COIN_ID];

  return (
    <Card>
      <Text style={text.muted}>1 SOL</Text>
      {query.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : sol && query.data ? (
        <>
          <Text style={styles.price} testID="sol-price">
            {formatMoney(sol.price, query.data.currency)}
          </Text>
          {sol.change24h !== null && (
            <Text style={sol.change24h >= 0 ? styles.up : styles.down}>
              {formatChange(sol.change24h)} today
            </Text>
          )}
          {(sol.stale || query.isError) && (
            <Text style={text.muted}>This price may be out of date.</Text>
          )}
          <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
        </>
      ) : (
        <>
          <Text style={text.muted}>We couldn&apos;t get the price.</Text>
          <Button title="Try again" variant="secondary" onPress={() => void query.refetch()} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  price: { color: colors.text, fontSize: 32, fontWeight: '800' },
  up: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  down: { color: colors.danger, fontSize: 15, fontWeight: '700' },
});
