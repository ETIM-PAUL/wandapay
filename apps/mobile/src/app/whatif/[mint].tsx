import { RECURRING_EVERY_DAYS, type WhatIfDays, type WhatIfMode } from '@wandapay/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { useCurrency } from '@/features/currency/currency-provider';
import { Choice } from '@/features/swap/ui';
import { describeWhatIf } from '@/features/whatif/summary';
import { usePlans, useStartPlan, useStopPlan, useWhatIf } from '@/features/whatif/use-whatif';
import { colors, space, radius } from '@/theme';

export default function WhatIfScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>();
  const { currency } = useCurrency();
  const [mode, setMode] = useState<WhatIfMode>('weekly');
  const [days, setDays] = useState<WhatIfDays>(365);
  const [typed, setTyped] = useState('10000');
  const amount = Number(typed.replace(/,/g, ''));
  const valid = Number.isFinite(amount) && amount > 0;
  const result = useWhatIf(mint ?? '', { mode, amount: valid ? amount : 0, days });
  const start = useStartPlan();
  const plans = usePlans();
  const stop = useStopPlan();
  const [every, setEvery] = useState<(typeof RECURRING_EVERY_DAYS)[number]>(7);

  if (typeof mint !== 'string' || !currency) return null;
  const data = result.data;

  return (
    <Screen>
      <Card>
        <Text style={text.title}>What if</Text>
        <View style={styles.row}>
          <Choice
            label="Saved weekly"
            selected={mode === 'weekly'}
            onPress={() => setMode('weekly')}
          />
          <Choice label="Bought once" selected={mode === 'hold'} onPress={() => setMode('hold')} />
        </View>
        <View style={styles.row}>
          {([90, 180, 365] as const).map((choice) => (
            <Choice
              key={choice}
              label={`${choice} days`}
              selected={days === choice}
              onPress={() => setDays(choice)}
            />
          ))}
        </View>
        <Text style={text.muted}>Amount in {currency}</Text>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          keyboardType="numeric"
          style={styles.input}
          accessibilityLabel="Amount"
          testID="whatif-amount"
        />
        {result.isFetching && valid ? <ActivityIndicator color={colors.accent} /> : null}
        {data ? <Text style={text.body}>{describeWhatIf(data, currency)}</Text> : null}
        {result.error ? <Text style={text.error}>{result.error.message}</Text> : null}
        {data ? <Text style={text.muted}>{data.attribution}</Text> : null}
      </Card>

      {data ? (
        <Card>
          <Text style={text.heading}>Start it now</Text>
          <Text style={text.muted}>
            Wandapay reminds you on this schedule and opens the buy ready to review. Nothing is
            bought until you check it and sign with your wallet.
          </Text>
          <View style={styles.row}>
            {RECURRING_EVERY_DAYS.map((choice) => (
              <Choice
                key={choice}
                label={choice === 1 ? 'Daily' : choice === 7 ? 'Weekly' : `${choice} days`}
                selected={every === choice}
                onPress={() => setEvery(choice)}
              />
            ))}
          </View>
          <Button
            title="Start it now"
            busy={start.isPending}
            testID="whatif-start"
            onPress={() =>
              start.mutate(
                {
                  mint,
                  symbol: data.symbol,
                  everyDays: every,
                  // Per purchase: the weekly amount, or the one-off amount.
                  amountUsd:
                    mode === 'weekly'
                      ? data.result.investedUsd / data.result.buys
                      : data.result.investedUsd,
                },
                {
                  onSuccess: () =>
                    router.push({ pathname: '/swap/[mint]', params: { mint, side: 'buy' } }),
                },
              )
            }
          />
          {start.error ? <Text style={text.error}>{start.error.message}</Text> : null}
        </Card>
      ) : null}

      {plans.data && plans.data.plans.length > 0 ? (
        <Card>
          <Text style={text.heading}>Your recurring buys</Text>
          {plans.data.plans.map((plan) => (
            <View key={plan.id} style={styles.plan}>
              <Text style={[text.body, styles.grow]}>
                {plan.symbol} every {plan.everyDays} days
              </Text>
              <Button title="Stop" variant="secondary" onPress={() => stop.mutate(plan.id)} />
            </View>
          ))}
          {!plans.data.pushConfigured ? (
            <Text style={text.muted}>Reminders are not switched on at the server yet.</Text>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  input: {
    color: colors.text,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.sm,
    fontSize: 18,
  },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
