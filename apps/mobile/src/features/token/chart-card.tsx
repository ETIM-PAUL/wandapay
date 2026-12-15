import { CHART_RANGES, type ChartRange } from '@wandapay/shared';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Svg, { Polyline } from 'react-native-svg';

import { Card, text } from '@/components/screen';
import { formatChange, formatPrice } from '@/features/prices/format';
import { colors, space, radius } from '@/theme';

import { chartPoints } from './chart-points';
import { useChart } from './queries';
import { Unavailable } from './unavailable';

const HEIGHT = 160;

export function ChartCard({ mint }: { mint: string }) {
  const [range, setRange] = useState<ChartRange>('1D');
  const [width, setWidth] = useState(0);
  const query = useChart(mint, range);
  const chart = query.data;

  if (query.isError && !chart) {
    return (
      <Unavailable title="Price chart" error={query.error} retry={() => void query.refetch()} />
    );
  }

  const closes = chart?.candles.map((candle) => candle.close * chart.rate) ?? [];
  const points = chartPoints(closes, width, HEIGHT);
  const change = closes.length > 1 ? (closes.at(-1)! / closes[0]! - 1) * 100 : 0;
  const money = (price: number) =>
    formatPrice({ price, approximate: chart!.approximate }, chart!.currency);

  return (
    <Card>
      <Text style={text.heading}>Price chart</Text>
      <View style={styles.ranges}>
        {CHART_RANGES.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: option === range }}
            onPress={() => setRange(option)}
            style={[styles.range, option === range && styles.selected]}
          >
            <Text style={option === range ? styles.selectedLabel : text.muted}>{option}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.plot} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {points ? (
          <Svg width={width} height={HEIGHT}>
            <Polyline
              points={points}
              fill="none"
              stroke={change >= 0 ? colors.accent : colors.danger}
              strokeWidth={2}
            />
          </Svg>
        ) : query.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text style={text.muted}>Not enough trades to draw a chart yet.</Text>
        )}
      </View>
      {points && !query.isPlaceholderData && (
        <Text style={text.muted}>
          {formatChange(change)} · low {money(Math.min(...closes))} · high{' '}
          {money(Math.max(...closes))}
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  ranges: { flexDirection: 'row', gap: space.sm },
  range: { paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg },
  selected: { backgroundColor: colors.accent },
  selectedLabel: { color: colors.onAccent, fontWeight: '700' },
  plot: { height: HEIGHT, justifyContent: 'center' },
});
