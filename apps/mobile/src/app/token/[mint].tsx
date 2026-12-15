import { isSolanaAddress, PRICE_ATTRIBUTION, type ResolveResponse } from '@wandapay/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { shareBuyBlink } from '@/features/links/share';
import { Card, Screen, text } from '@/components/screen';
import { formatChange, formatPrice } from '@/features/prices/format';
import { useFiatPrices } from '@/features/prices/use-fiat-prices';
import { AlertCard } from '@/features/alerts/alert-card';
import { ChartCard } from '@/features/token/chart-card';
import { MarketCard } from '@/features/token/market-card';
import { useToken } from '@/features/token/queries';
import { SafetyCard } from '@/features/token/safety-card';
import { Unavailable } from '@/features/token/unavailable';
import { colors, space } from '@/theme';

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>();

  // The address can arrive in a link from outside the app.
  if (typeof mint !== 'string' || !isSolanaAddress(mint)) {
    return (
      <Screen>
        <Card>
          <Text style={text.body}>That is not a Solana token address.</Text>
        </Card>
      </Screen>
    );
  }
  return <Token key={mint} mint={mint} />;
}

function Token({ mint }: { mint: string }) {
  const query = useToken(mint);

  return (
    <Screen>
      {query.data ? (
        <Header found={query.data} />
      ) : query.isPending ? (
        <Card>
          <ActivityIndicator color={colors.accent} />
        </Card>
      ) : (
        <Unavailable title="Token" error={query.error} retry={() => void query.refetch()} />
      )}
      <SafetyCard mint={mint} />
      <View style={styles.trade}>
        <View style={styles.tradeButton}>
          <Button
            title="Buy"
            onPress={() => router.push({ pathname: '/swap/[mint]', params: { mint, side: 'buy' } })}
            testID="token-buy"
          />
        </View>
        <View style={styles.tradeButton}>
          <Button
            title="Sell"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/swap/[mint]', params: { mint, side: 'sell' } })
            }
            testID="token-sell"
          />
        </View>
      </View>
      <Button
        title="What if you had bought"
        variant="secondary"
        onPress={() => router.push({ pathname: '/whatif/[mint]', params: { mint } })}
        testID="token-whatif"
      />
      {query.data ? (
        <Button
          title="Share a buy link"
          variant="secondary"
          onPress={() => void shareBuyBlink(mint, query.data.token.symbol.toUpperCase())}
          testID="token-blink"
        />
      ) : null}
      {query.data && <AlertCard mint={mint} symbol={query.data.token.symbol} />}
      <ChartCard mint={mint} />
      <MarketCard mint={mint} />
      {query.data && query.data.alternatives.length > 0 && <Alternatives found={query.data} />}
      <Text style={[text.muted, styles.attribution]}>{PRICE_ATTRIBUTION}</Text>
    </Screen>
  );
}

function Header({ found: { token } }: { found: ResolveResponse }) {
  const prices = useFiatPrices({ mints: [token.mint] });
  const price = prices.data?.prices[token.mint];

  return (
    <Card>
      <View style={styles.name}>
        {/* The first letter stands in until the logo loads, or for good if it never does. */}
        <View style={styles.logo}>
          <Text style={text.title}>{token.symbol.slice(0, 1).toUpperCase()}</Text>
          {token.logoUrl && <Image source={{ uri: token.logoUrl }} style={styles.image} />}
        </View>
        <View style={styles.titles}>
          <Text style={text.title}>{token.symbol.toUpperCase()}</Text>
          <Text style={text.muted}>{token.name}</Text>
        </View>
      </View>
      {prices.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : price && prices.data ? (
        <>
          <Text style={styles.price} testID="token-price">
            {formatPrice(price, prices.data.currency)}
          </Text>
          {price.change24h !== null && (
            <Text style={price.change24h >= 0 ? styles.up : styles.down}>
              {formatChange(price.change24h)} today
            </Text>
          )}
          {price.stale && <Text style={text.muted}>This price may be out of date.</Text>}
        </>
      ) : (
        <Text style={text.muted}>No price for this token right now.</Text>
      )}
      <Text selectable style={text.mono}>
        {token.mint}
      </Text>
      <Text style={text.muted}>{PRICE_ATTRIBUTION}</Text>
    </Card>
  );
}

/** A ticker can mean several tokens, and copycats rely on that. */
function Alternatives({ found }: { found: ResolveResponse }) {
  return (
    <Card>
      <Text style={text.heading}>Not the one you meant?</Text>
      {found.alternatives.map((other) => (
        <Pressable
          key={other.mint}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: other.mint } })}
          style={styles.other}
        >
          <Text style={text.body}>
            {other.symbol.toUpperCase()} · {other.name}
          </Text>
          <Text style={text.muted}>
            {other.mint.slice(0, 4)}…{other.mint.slice(-4)}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  name: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  titles: { flex: 1 },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { position: 'absolute', width: 48, height: 48, borderRadius: 24 },
  price: { color: colors.text, fontSize: 32, fontWeight: '800' },
  up: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  down: { color: colors.danger, fontSize: 15, fontWeight: '700' },
  other: { paddingVertical: space.sm },
  attribution: { textAlign: 'center' },
  trade: { flexDirection: 'row', gap: space.sm },
  tradeButton: { flex: 1 },
});
