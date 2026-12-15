import { PRICE_ATTRIBUTION, SOL_COIN_ID } from '@wandapay/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { coinsFor, formatCoins } from '@/features/lens/convert';
import { USDC_COIN_ID, useLensPrices } from '@/features/lens/use-lens';
import { formatMoney } from '@/features/prices/format';
import { colors } from '@/theme';

/** Price Lens: what a price on a tag is worth in SOL and USDC today. */
export default function Lens() {
  const { amount, currency } = useLocalSearchParams<{ amount?: string; currency?: string }>();
  const value = Number(amount);
  const code = typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) ? currency : null;

  if (!code || !(value > 0)) {
    return (
      <Screen>
        <Card>
          <Text style={text.body}>That is not a price we can read.</Text>
        </Card>
      </Screen>
    );
  }
  return <Converted amount={value} currency={code} />;
}

function Converted({ amount, currency }: { amount: number; currency: string }) {
  const query = useLensPrices(currency);
  const sol = coinsFor(amount, query.data?.prices[SOL_COIN_ID]?.price);
  const usdc = coinsFor(amount, query.data?.prices[USDC_COIN_ID]?.price);
  const approximate = Boolean(
    query.data?.prices[SOL_COIN_ID]?.approximate || query.data?.prices[USDC_COIN_ID]?.approximate,
  );
  const price = formatMoney(amount, currency);

  return (
    <Screen>
      <Card>
        <Text style={text.muted}>Price Lens</Text>
        {query.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : sol !== null && query.data ? (
          <>
            <Text style={styles.line} testID="lens-result">
              {price} = {approximate ? '≈' : ''}
              {formatCoins(sol)} SOL
            </Text>
            {usdc !== null && (
              <Text style={text.body}>
                or {approximate ? '≈' : ''}
                {formatCoins(usdc)} USDC
              </Text>
            )}
            {approximate && (
              <Text style={text.muted}>Converted from US dollars, so it&apos;s approximate.</Text>
            )}
            <Text style={text.muted}>At today&apos;s price. {PRICE_ATTRIBUTION}</Text>
          </>
        ) : (
          <>
            <Text style={text.muted}>
              {query.error instanceof ApiError && query.error.reason
                ? query.error.reason
                : 'We could not get the price. Check your connection and try again.'}
            </Text>
            <Button title="Try again" variant="secondary" onPress={() => void query.refetch()} />
          </>
        )}
      </Card>
      <Button title="Scan something else" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { color: colors.text, fontSize: 30, fontWeight: '800' },
});
