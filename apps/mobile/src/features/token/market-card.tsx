import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Card, text } from '@/components/screen';
import { formatCompact } from '@/features/prices/format';
import { colors } from '@/theme';

import { useMarket } from './queries';
import { Unavailable } from './unavailable';

export function MarketCard({ mint }: { mint: string }) {
  const query = useMarket(mint);

  if (query.isPending) {
    return (
      <Card>
        <Text style={text.heading}>Liquidity</Text>
        <ActivityIndicator color={colors.accent} />
      </Card>
    );
  }
  if (!query.data) {
    return <Unavailable title="Liquidity" error={query.error} retry={() => void query.refetch()} />;
  }

  const { summary, rate, currency, approximate } = query.data;
  const money = (usd: number) => `${approximate ? '≈' : ''}${formatCompact(usd * rate, currency)}`;
  const { ageDays, recent } = summary;

  return (
    <Card>
      <Text style={text.heading}>Liquidity</Text>
      <Row label="Available to trade" value={money(summary.liquidityUsd)} />
      <Row label="Traded in 24 hours" value={money(summary.volume24hUsd)} />
      {ageDays !== null && <Row label="Oldest pool" value={describeAge(ageDays)} />}
      {recent && (
        <Row label="Recent trades" value={`${Math.round(recent.sellShare * 100)}% selling`} />
      )}
    </Card>
  );
}

function describeAge(days: number) {
  if (days === 0) return 'Less than a day';
  return days === 1 ? '1 day' : `${days} days`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={text.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  value: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
