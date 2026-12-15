import type { SwapSubmitResponse } from '@wandapay/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Screen, text } from '@/components/screen';
import { colors, space, radius } from '@/theme';

/** One label and value on a review card. */
export function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={text.muted}>{label}</Text>
      <Text style={[text.body, styles.value]}>{value}</Text>
    </View>
  );
}

export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.chosen]}
    >
      <Text style={[styles.choiceText, selected && styles.chosenText]}>{label}</Text>
    </Pressable>
  );
}

/** How a swap or a payment ended: done, failed with nothing taken, or not known. */
export function Result({
  done,
  again,
  kind,
}: {
  done: SwapSubmitResponse;
  again: () => void;
  kind: 'swap' | 'payment';
}) {
  const color =
    done.status === 'success'
      ? colors.accent
      : done.status === 'failed'
        ? colors.danger
        : colors.warning;
  const noun = kind === 'swap' ? 'Swap' : 'Payment';
  const title =
    done.status === 'success'
      ? kind === 'swap'
        ? 'Swap complete'
        : 'Paid'
      : done.status === 'failed'
        ? `${noun} failed`
        : 'Not sure it went through';
  return (
    <Screen>
      <View style={[styles.result, { borderColor: color }]} testID={`${kind}-${done.status}`}>
        <Text style={[styles.resultTitle, { color }]}>{title}</Text>
        <Text style={text.body}>{done.message}</Text>
        {done.signature && (
          <Text selectable style={text.mono}>
            {done.signature}
          </Text>
        )}
      </View>
      <Button
        title={done.status === 'success' ? 'Done' : 'Try again'}
        onPress={done.status === 'success' ? () => router.back() : again}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  value: { flexShrink: 1, textAlign: 'right' },
  choice: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chosen: { backgroundColor: colors.accent, borderColor: colors.accent },
  choiceText: { color: colors.text, fontWeight: '700' },
  chosenText: { color: colors.onAccent },
  result: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 2,
    padding: space.md,
    gap: space.sm,
  },
  resultTitle: { fontSize: 28, fontWeight: '800' },
});
