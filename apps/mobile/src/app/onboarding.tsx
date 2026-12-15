import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { currencyOption, describeGuess, optionsWithFirst } from '@/features/currency/currencies';
import { useCurrency } from '@/features/currency/currency-provider';
import { colors, space } from '@/theme';

/** First run: confirm the currency the phone suggests, or pick another. Reused to change it later. */
export default function Onboarding() {
  const { currency, guess, setCurrency } = useCurrency();
  const [selected, setSelected] = useState(currency ?? guess.currency);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => optionsWithFirst(guess.currency), [guess.currency]);
  const chosen = currencyOption(selected);
  const firstRun = currency === null;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await setCurrency(selected);
      router.replace('/');
    } catch (cause) {
      console.warn('Could not save the currency', cause);
      setError('Could not save your choice. Try again.');
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Screen>
        <Text style={text.title}>
          {firstRun ? 'Your money, in your currency' : 'Display currency'}
        </Text>
        <Text style={text.muted}>
          {firstRun ? describeGuess(guess) : 'Prices, alerts and payments show in this currency.'}
        </Text>

        <Card>
          <View style={styles.row}>
            <Text style={styles.symbol}>{chosen.symbol}</Text>
            <View style={styles.grow}>
              <Text style={text.heading}>{chosen.name}</Text>
              <Text style={text.muted}>{chosen.code}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setChoosing(!choosing)}>
              <Text style={styles.link}>{choosing ? 'Done' : 'Change'}</Text>
            </Pressable>
          </View>
        </Card>

        {choosing && (
          <Card>
            {options.map((option) => (
              <Pressable
                key={option.code}
                accessibilityRole="radio"
                accessibilityState={{ selected: option.code === selected }}
                onPress={() => {
                  setSelected(option.code);
                  setChoosing(false);
                }}
                style={styles.option}
              >
                <Text style={[text.body, styles.grow]}>
                  {option.name} ({option.code})
                </Text>
                {option.code === selected && <Text style={styles.link}>✓</Text>}
              </Pressable>
            ))}
          </Card>
        )}

        {error && <Text style={text.error}>{error}</Text>}
        <Button title={firstRun ? 'Continue' : 'Save'} onPress={save} busy={saving} />
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grow: { flex: 1 },
  symbol: { color: colors.accent, fontSize: 32, fontWeight: '800', minWidth: 48 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.sm },
});
