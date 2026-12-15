import Ionicons from '@expo/vector-icons/Ionicons';
import type { SafetyReason, SafetyResponse, SafetyVerdict } from '@wandapay/shared';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Card, text } from '@/components/screen';
import { colors, space, radius } from '@/theme';

import { Unavailable } from './unavailable';
import { useSafety } from './queries';

const VERDICTS: Record<SafetyVerdict, { label: string; color: string }> = {
  safe: { label: 'Looks safe', color: colors.accent },
  caution: { label: 'Be careful', color: colors.warning },
  risky: { label: 'Risky', color: colors.danger },
};

const MARKS: Record<
  SafetyReason['level'],
  { icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  risk: { icon: 'close-circle', color: colors.danger },
  warning: { icon: 'alert-circle', color: colors.warning },
  good: { icon: 'checkmark-circle', color: colors.accent },
  info: { icon: 'information-circle', color: colors.muted },
};

export function SafetyCard({ mint }: { mint: string }) {
  const query = useSafety(mint);

  if (query.isPending) {
    return (
      <Card>
        <Text style={text.heading}>Safety check</Text>
        <ActivityIndicator color={colors.accent} />
        <Text style={text.muted}>Checking holders, liquidity and whether it can be sold…</Text>
      </Card>
    );
  }
  if (!query.data) {
    return (
      <Unavailable title="Safety check" error={query.error} retry={() => void query.refetch()} />
    );
  }
  return <Verdict safety={query.data} />;
}

export function Verdict({ safety }: { safety: SafetyResponse }) {
  const verdict = VERDICTS[safety.verdict];
  const { lossPercent } = safety.swap;
  // A large loss is already one of the reasons, so it isn't said twice.
  const lossSaid = safety.reasons.some((reason) => reason.text.includes('straight back'));

  return (
    <View style={[styles.card, { borderColor: verdict.color }]} testID="safety-verdict">
      <Text style={text.muted}>Safety check</Text>
      <Text style={[styles.verdict, { color: verdict.color }]}>{verdict.label}</Text>
      {safety.reasons.map((reason) => (
        <View key={reason.text} style={styles.reason}>
          <Ionicons name={MARKS[reason.level].icon} size={18} color={MARKS[reason.level].color} />
          <Text style={[text.body, styles.reasonText]}>{reason.text}</Text>
        </View>
      ))}
      {lossPercent !== null && !lossSaid && (
        // The test runs at a fixed dollar size, which would only confuse in another currency.
        <Text style={text.muted}>
          A test purchase sold straight back would lose {lossPercent.toFixed(1)}%.
        </Text>
      )}
      <Text style={text.muted}>{safety.disclaimer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 2,
    padding: space.md,
    gap: space.sm,
  },
  verdict: { fontSize: 28, fontWeight: '800' },
  reason: { flexDirection: 'row', gap: space.sm },
  reasonText: { flex: 1 },
});
