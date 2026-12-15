import { ALERT_KINDS, type AlertKind, describeAlert } from '@wandapay/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { colors, space, radius } from '@/theme';

import { PushUnavailable, useCreateAlert } from './use-alerts';

const KINDS: Record<AlertKind, { label: string; unit: string }> = {
  price_above: { label: 'Price above', unit: 'US dollars' },
  price_below: { label: 'Price below', unit: 'US dollars' },
  liquidity_below: { label: 'Liquidity below', unit: 'US dollars' },
  holders_above: { label: 'Top 10 hold over', unit: 'percent' },
};

/** Sets an alert for one token. The server checks every 30 seconds and pushes when it trips. */
export function AlertCard({ mint, symbol }: { mint: string; symbol: string }) {
  const create = useCreateAlert();
  const [kind, setKind] = useState<AlertKind>('price_below');
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    setProblem(null);
    setSaved(null);
    const threshold = Number(value.replace(',', '.'));
    if (!(threshold > 0)) {
      setProblem('Enter a number above zero.');
      return;
    }
    try {
      await create.mutateAsync({ mint, symbol, kind, threshold });
      setSaved(`We will tell you when ${describeAlert({ kind, threshold, symbol })}.`);
      setValue('');
    } catch (error) {
      setProblem(
        error instanceof PushUnavailable
          ? error.message
          : error instanceof ApiError && error.reason
            ? error.reason
            : 'We could not save the alert. Try again.',
      );
    }
  }

  return (
    <Card>
      <Text style={text.heading}>Set an alert</Text>
      <View style={styles.kinds}>
        {ALERT_KINDS.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: kind === option }}
            onPress={() => setKind(option)}
            style={[styles.kind, kind === option && styles.chosen]}
          >
            <Text style={[styles.kindText, kind === option && styles.chosenText]}>
              {KINDS[option].label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        placeholder={`Amount in ${KINDS[kind].unit}`}
        placeholderTextColor={colors.muted}
        style={styles.input}
        testID="alert-value"
      />
      <Button
        title="Set alert"
        variant="secondary"
        busy={create.isPending}
        disabled={!value.trim()}
        onPress={() => void save()}
        testID="alert-save"
      />
      {saved && <Text style={text.muted}>{saved}</Text>}
      {problem && <Text style={text.error}>{problem}</Text>}
      <Pressable accessibilityRole="link" onPress={() => router.push('/alerts')}>
        <Text style={styles.link}>See all my alerts</Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  kind: {
    paddingHorizontal: space.md,
    minHeight: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chosen: { backgroundColor: colors.accent, borderColor: colors.accent },
  kindText: { color: colors.text, fontWeight: '600' },
  chosenText: { color: colors.onAccent },
  input: {
    color: colors.text,
    fontSize: 20,
    borderBottomWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.sm,
  },
  link: { color: colors.accent, fontWeight: '700', paddingVertical: space.xs },
});
