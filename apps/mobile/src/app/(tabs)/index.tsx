import { useQuery } from '@tanstack/react-query';
import type { HealthResponse } from '@wandapay/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { config } from '@/config';
import { useApi } from '@/features/api/use-api';
import { currencyOption } from '@/features/currency/currencies';
import { useCurrency } from '@/features/currency/currency-provider';
import { useAppLock } from '@/features/lock/app-lock-provider';
import { PerksCard } from '@/features/perks/perks-card';
import { PortfolioCards } from '@/features/portfolio/portfolio-cards';
import { SolPriceCard } from '@/features/prices/sol-price-card';
import { describeWalletError, shortAddress } from '@/features/wallet/wallet-errors';
import { useWallet } from '@/features/wallet/wallet-provider';
import { WidgetCard } from '@/features/widget/widget-card';
import { colors, space, radius } from '@/theme';

export default function Home() {
  const { currency } = useCurrency();
  const { status: lockStatus } = useAppLock();
  const option = currencyOption(currency ?? 'USD');
  const { account } = useWallet();

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Prices in ${option.name}. Change`}
        onPress={() => router.push('/onboarding')}
        style={styles.chip}
      >
        <Text style={styles.chipText}>
          {option.symbol} {option.code}
        </Text>
        <Text style={text.muted}>Change</Text>
      </Pressable>

      {lockStatus === 'unprotected' && (
        <Card>
          <Text style={styles.warning}>This phone has no screen lock</Text>
          <Text style={text.muted}>
            Wandapay can only lock itself when the phone has a fingerprint, PIN or pattern. Add one
            in Settings.
          </Text>
        </Card>
      )}

      <PerksCard />
      {account && <PortfolioCards key={account.address} address={account.address} />}
      <SolPriceCard />
      {account && <WidgetCard />}
      <WalletCard />
      {config.env !== 'prod' && <DevFooter />}
    </Screen>
  );
}

function WalletCard() {
  const { account, restoring, connect, disconnect, signMessage } = useWallet();
  const [busy, setBusy] = useState<'connect' | 'sign' | 'disconnect' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signed, setSigned] = useState(false);

  async function run(action: NonNullable<typeof busy>, task: () => Promise<unknown>) {
    setBusy(action);
    setError(null);
    try {
      await task();
      return true;
    } catch (cause) {
      setError(describeWalletError(cause));
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (restoring) {
    return (
      <Card>
        <ActivityIndicator color={colors.accent} />
      </Card>
    );
  }

  if (!account) {
    return (
      <Card>
        <Text style={text.heading}>Connect your wallet</Text>
        <Text style={text.muted}>
          Wandapay reads your balances and asks your wallet before anything is signed. Your keys
          never leave the wallet.
        </Text>
        {/* Not the SDK's native SeekerConnectButton: it is a Compose view, and inside a tab screen
            React Native measures it before it is attached to a window, which crashes the app. */}
        <Button
          title="Connect wallet"
          busy={busy === 'connect'}
          disabled={busy !== null}
          onPress={() => void run('connect', connect).then((ok) => ok && setSigned(false))}
          testID="connect-wallet"
        />
        {error && <Text style={text.error}>{error}</Text>}
      </Card>
    );
  }

  const message = new TextEncoder().encode(
    `Wandapay: confirm that you own ${account.address}.\nSigning costs nothing and sends no transaction.`,
  );

  return (
    <Card>
      <Text style={text.muted}>Connected wallet</Text>
      <Text style={text.heading}>{shortAddress(account.address)}</Text>
      <Text selectable style={text.mono} testID="wallet-address">
        {account.address}
      </Text>
      {account.label !== account.address && <Text style={text.muted}>{account.label}</Text>}

      {signed ? (
        <Text style={styles.success}>Confirmed: your wallet signed. Nothing was sent.</Text>
      ) : (
        <Button
          title="Confirm it's your wallet"
          busy={busy === 'sign'}
          disabled={busy !== null}
          onPress={() => void run('sign', () => signMessage(message)).then((ok) => setSigned(ok))}
          testID="confirm-wallet"
        />
      )}
      <Button
        title="Disconnect"
        variant="secondary"
        busy={busy === 'disconnect'}
        disabled={busy !== null}
        onPress={() => void run('disconnect', disconnect)}
        testID="disconnect-wallet"
      />
      {error && <Text style={text.error}>{error}</Text>}
    </Card>
  );
}

/** Staging and dev only: which backend this build talks to, and whether it answers. */
function DevFooter() {
  const api = useApi();
  const health = useQuery({
    queryKey: ['health', config.apiUrl],
    queryFn: () => api.get<HealthResponse>('/health'),
    retry: false,
  });
  const apiStatus = health.isPending ? '…' : health.isError ? 'unreachable' : health.data.status;

  return (
    <View style={styles.footer}>
      <Text style={text.muted}>
        {config.env} · {config.cluster} · API {apiStatus}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  chipText: { color: colors.text, fontWeight: '700' },
  warning: { color: colors.warning, fontSize: 16, fontWeight: '700' },
  success: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  footer: { alignItems: 'center', paddingTop: space.lg },
});
