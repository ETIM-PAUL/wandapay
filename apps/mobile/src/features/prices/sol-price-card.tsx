import { PRICE_ATTRIBUTION, SOL_COIN_ID } from '@wandapay/shared';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { colors } from '@/theme';

import { formatChange, formatPrice } from './format';
import { useFiatPrices } from './use-fiat-prices';

export function SolPriceCard() {
  const query = useFiatPrices({ ids: [SOL_COIN_ID] });
  const sol = query.data?.prices[SOL_COIN_ID];

  return (
    <Card>
      <Text style={text.muted}>1 SOL</Text>
      {query.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : sol && query.data ? (
        <>
          <Text style={styles.price} testID="sol-price">
            {formatPrice(sol, query.data.currency)}
          </Text>
          {sol.change24h !== null && (
            <Text style={sol.change24h >= 0 ? styles.up : styles.down}>
              {formatChange(sol.change24h)} today
            </Text>
          )}
          {(sol.stale || query.isError) && (
            <Text style={text.muted}>This price may be out of date.</Text>
          )}
          {sol.approximate && (
            <Text style={text.muted}>Converted from US dollars, so it&apos;s approximate.</Text>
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
