import { useQuery } from '@tanstack/react-query';
import {
  PRICE_ATTRIBUTION,
  RWA_TYPES,
  type RwaAsset,
  type RwaResponse,
  type RwaToken,
  type RwaType,
} from '@wandapay/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { useApi } from '@/features/api/use-api';
import { useCurrency } from '@/features/currency/currency-provider';
import { formatChange, formatCompact, formatPrice } from '@/features/prices/format';
import { describePremium, THIN_LIQUIDITY_USD } from '@/features/rwa/describe';
import { Unavailable } from '@/features/token/unavailable';
import { colors, space, radius } from '@/theme';

const LABELS: Record<RwaType, string> = { stock: 'Stocks', etf: 'Funds', commodity: 'Commodities' };

export default function RealAssets() {
  const api = useApi();
  const { currency } = useCurrency();
  const [type, setType] = useState<RwaType | null>(null);
  const query = useQuery({
    queryKey: ['rwa', currency],
    queryFn: () => api.get<RwaResponse>('/v1/rwa'),
    // The list fills in over a few requests the first time.
    refetchInterval: (latest) => (latest.state.data?.complete === false ? 10_000 : 60_000),
    retry: 1,
  });

  if (query.isPending) {
    return (
      <Screen>
        <Card>
          <ActivityIndicator color={colors.accent} />
        </Card>
      </Screen>
    );
  }
  if (!query.data) {
    return (
      <Screen>
        <Unavailable title="Real assets" error={query.error} retry={() => void query.refetch()} />
      </Screen>
    );
  }

  const data = query.data;
  const assets = data.assets.filter((asset) => !type || asset.type === type);

  return (
    <Screen>
      <Text style={text.muted}>
        Each token is compared with the average price of all tokens tracking the same asset. That is
        not the stock exchange&apos;s price.
      </Text>
      <View style={styles.filters}>
        {[null, ...RWA_TYPES].map((option) => (
          <Pressable
            key={option ?? 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: option === type }}
            onPress={() => setType(option)}
            style={[styles.filter, option === type && styles.selected]}
          >
            <Text style={option === type ? styles.selectedLabel : text.muted}>
              {option ? LABELS[option] : 'All'}
            </Text>
          </Pressable>
        ))}
      </View>
      {assets.map((asset) => (
        <Asset key={asset.id} asset={asset} data={data} />
      ))}
      {!data.complete && <Text style={text.muted}>Still finding more…</Text>}
      {data.complete && assets.length === 0 && (
        <Card>
          <Text style={text.muted}>Nothing to show here right now.</Text>
          <Button title="Try again" variant="secondary" onPress={() => void query.refetch()} />
        </Card>
      )}
      <Text style={[text.muted, styles.attribution]}>{PRICE_ATTRIBUTION}</Text>
    </Screen>
  );
}

function Asset({ asset, data }: { asset: RwaAsset; data: RwaResponse }) {
  const price = (usd: number) =>
    formatPrice({ price: usd * data.rate, approximate: data.approximate }, data.currency);

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={text.heading}>{asset.name}</Text>
          <Text style={text.muted}>{asset.symbol} · average of its tokens</Text>
        </View>
        <View style={styles.right}>
          {asset.priceUsd !== null && <Text style={styles.value}>{price(asset.priceUsd)}</Text>}
          {asset.change24h !== null && (
            <Text style={asset.change24h >= 0 ? styles.up : styles.down}>
              {formatChange(asset.change24h)}
            </Text>
          )}
        </View>
      </View>
      {asset.tokens.map((token) => (
        <Token key={token.mint} token={token} data={data} price={price} />
      ))}
    </Card>
  );
}

function Token({
  token,
  data,
  price,
}: {
  token: RwaToken;
  data: RwaResponse;
  price: (usd: number) => string;
}) {
  const { premiumPercent, liquidityUsd } = token;
  const liquidity =
    liquidityUsd === null
      ? 'Liquidity unknown'
      : `${data.approximate ? '≈' : ''}${formatCompact(liquidityUsd * data.rate, data.currency)} liquidity`;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: token.mint } })}
      style={({ pressed }) => [styles.token, pressed && styles.dim]}
    >
      <View style={styles.row}>
        <Text style={[styles.value, styles.grow]}>{token.symbol}</Text>
        <Text style={styles.value}>
          {token.priceUsd === null ? 'No price' : price(token.priceUsd)}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={[text.muted, styles.grow]}>{token.issuer}</Text>
        <Text style={text.muted}>{liquidity}</Text>
      </View>
      {premiumPercent !== null ? (
        <Text style={text.body}>{describePremium(premiumPercent)}</Text>
      ) : (
        token.priceUsd !== null && (
          <Text style={text.muted}>Tracks a different amount, so it isn&apos;t compared.</Text>
        )
      )}
      {liquidityUsd !== null && liquidityUsd < THIN_LIQUIDITY_USD && (
        <Text style={styles.warning}>
          Very little liquidity: hard to buy or sell at this price.
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  filter: { paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg },
  selected: { backgroundColor: colors.accent },
  selectedLabel: { color: colors.onAccent, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  value: { color: colors.text, fontSize: 15, fontWeight: '700' },
  token: {
    gap: 2,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dim: { opacity: 0.6 },
  up: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  down: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  warning: { color: colors.warning, fontSize: 14 },
  attribution: { textAlign: 'center' },
});
