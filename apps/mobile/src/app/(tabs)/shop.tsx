import type { Charge } from '@wandapay/shared';
import { isSolanaAddress } from '@wandapay/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { ApiError } from '@/features/api/api-client';
import { getPushToken, PushUnavailable } from '@/features/alerts/use-alerts';
import { useCurrency } from '@/features/currency/currency-provider';
import { confirmIdentity } from '@/features/lock/confirm';
import { today } from '@/features/merchant/sales';
import { readPayout, readShopName, savePayout, saveShopName } from '@/features/merchant/shop-store';
import { useCharges, useCreateCharge } from '@/features/merchant/use-merchant';
import { formatMoney } from '@/features/prices/format';
import { redrawWidgets } from '@/features/widget/refresh';
import { dayKey } from '@/features/widget/sales-view';
import { saveSales, saveShopToken } from '@/features/widget/widget-store';
import { Choice } from '@/features/swap/ui';
import { useWallet } from '@/features/wallet/wallet-provider';
import { colors, space, radius } from '@/theme';

/** Merchant mode: set a price in your own currency, show the code, see the money arrive. */
export default function Shop() {
  const { account, connect } = useWallet();
  const { currency } = useCurrency();
  const charges = useCharges();
  const create = useCreateCharge();
  const [payout, setPayout] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [stamps, setStamps] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void Promise.all([readPayout(), readShopName()]).then(([saved, shop]) => {
      setPayout(saved);
      setName(shop ?? '');
    });
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Keeps the home-screen sales widget on the same figures the shop shows.
  const chargeData = charges.data;
  useEffect(() => {
    if (!chargeData) return;
    void (async () => {
      await saveShopToken(await getPushToken());
      const at = Date.now();
      await saveSales({ ...today(chargeData.charges, at), day: dayKey(at), updatedAt: at });
      await redrawWidgets();
    })().catch(() => undefined);
  }, [chargeData]);

  const paidTo = payout ?? account?.address;

  if (!account) {
    return (
      <Screen>
        <Card>
          <Text style={text.heading}>Take payments</Text>
          <Text style={text.body}>
            Connect your wallet and customers can pay you in any token. You always receive USDC,
            straight into your wallet.
          </Text>
          <Button title="Connect wallet" onPress={() => void connect().catch(() => undefined)} />
        </Card>
      </Screen>
    );
  }

  async function charge() {
    setProblem(null);
    const price = Number(amount.replace(',', '.'));
    if (!(price > 0) || !currency || !paidTo) {
      setProblem('Enter the price above zero.');
      return;
    }
    try {
      await saveShopName(name);
      const made = await create.mutateAsync({
        payout: paidTo,
        label: name.trim() || undefined,
        loyaltyEvery: stamps ?? undefined,
        fiat: { currency, amount: Math.round(price * 100) / 100 },
      });
      setAmount('');
      router.push({ pathname: '/charge/[id]', params: { id: made.id } });
    } catch (error) {
      setProblem(
        error instanceof PushUnavailable
          ? error.message
          : error instanceof ApiError && error.reason
            ? error.reason
            : 'We could not make the charge. Try again.',
      );
    }
  }

  const list = charges.data?.charges ?? [];
  const day = today(list, now);

  return (
    <Screen>
      <Card>
        <Text style={text.muted}>Today</Text>
        <Text style={styles.total} testID="shop-today">
          {day.currency
            ? formatMoney(day.total, day.currency)
            : currency
              ? formatMoney(0, currency)
              : '—'}
        </Text>
        <Text style={text.muted}>{day.count === 1 ? '1 sale' : `${day.count} sales`}</Text>
      </Card>

      <Card>
        <Text style={text.heading}>New charge</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Shop name (shown to the customer)"
          placeholderTextColor={colors.muted}
          style={styles.input}
          maxLength={50}
        />
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder={`Price in ${currency ?? 'your currency'}`}
          placeholderTextColor={colors.muted}
          style={[styles.input, styles.price]}
          testID="shop-amount"
        />
        <Text style={text.muted}>Loyalty card</Text>
        <View style={styles.chips}>
          {[null, 5, 10].map((option) => (
            <Choice
              key={String(option)}
              label={option === null ? 'Off' : `Every ${option}th free`}
              selected={stamps === option}
              onPress={() => setStamps(option)}
            />
          ))}
        </View>
        <Button
          title="Show payment code"
          busy={create.isPending}
          disabled={!amount.trim()}
          onPress={() => void charge()}
          testID="shop-charge"
        />
        {problem && <Text style={text.error}>{problem}</Text>}
        <Text style={text.muted}>
          The customer pays in any token. You receive the exact price in USDC, and they get an NFT
          receipt in their wallet.
        </Text>
      </Card>

      <Payout
        current={payout}
        connected={account.address}
        onChange={async (next) => {
          await savePayout(next);
          setPayout(next);
        }}
      />

      <Text style={text.heading}>Sales</Text>
      {charges.isPending ? (
        <ActivityIndicator color={colors.accent} />
      ) : charges.isError ? (
        <Card>
          <Text style={text.muted}>
            {charges.error instanceof PushUnavailable
              ? charges.error.message
              : 'We could not load your sales. Check your connection.'}
          </Text>
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <Text style={text.muted}>No charges yet.</Text>
        </Card>
      ) : (
        list.slice(0, 30).map((item) => <Row key={item.id} charge={item} />)
      )}
    </Screen>
  );
}

function Row({ charge }: { charge: Charge }) {
  const paid = charge.paidAt !== undefined;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/charge/[id]', params: { id: charge.id } })}
    >
      <Card>
        <View style={styles.row}>
          <Text style={text.body}>{formatMoney(charge.fiat.amount, charge.fiat.currency)}</Text>
          <Text style={paid ? styles.paid : text.muted}>{paid ? 'Paid' : 'Waiting'}</Text>
        </View>
        <Text style={text.muted}>
          {charge.label ? `${charge.label} · ` : ''}
          {new Date(charge.paidAt ?? charge.createdAt).toLocaleString()}
        </Text>
      </Card>
    </Pressable>
  );
}

/** Where sales are paid. Changing it needs the fingerprint, so a stolen unlocked phone cannot redirect them. */
function Payout({
  current,
  connected,
  onChange,
}: {
  current: string | null;
  connected: string;
  onChange: (address: string | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function change(next: string | null) {
    setMessage(null);
    if (next !== null && !isSolanaAddress(next.trim())) {
      setMessage('That is not a wallet address.');
      return;
    }
    if (!(await confirmIdentity('Confirm to change where your sales are paid'))) {
      setMessage(
        'Not changed. Set a screen lock, then confirm with it to change the payout wallet.',
      );
      return;
    }
    await onChange(next?.trim() ?? null);
    setEditing(false);
    setValue('');
  }

  return (
    <Card>
      <Text style={text.heading}>Paid into</Text>
      <Text selectable style={text.mono}>
        {current ?? connected}
      </Text>
      <Text style={text.muted}>{current ? 'A wallet you chose.' : 'Your connected wallet.'}</Text>
      {editing ? (
        <>
          <TextInput
            value={value}
            onChangeText={setValue}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Wallet address"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Button
            title="Confirm with fingerprint"
            disabled={!value.trim()}
            onPress={() => void change(value)}
          />
          <Button title="Cancel" variant="secondary" onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          <Button
            title="Change payout wallet"
            variant="secondary"
            onPress={() => setEditing(true)}
          />
          {current && (
            <Button
              title="Use my connected wallet"
              variant="secondary"
              onPress={() => void change(null)}
            />
          )}
        </>
      )}
      {message && <Text style={text.error}>{message}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  total: { color: colors.text, fontSize: 36, fontWeight: '800' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    color: colors.text,
    fontSize: 16,
  },
  price: { fontSize: 24, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', gap: space.sm },
  paid: { color: colors.accent, fontWeight: '700' },
});
