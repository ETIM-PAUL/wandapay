import { isSolanaAddress, parsePayRequest, PRICE_ATTRIBUTION, SOL_MINT } from '@wandapay/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { useFiatPrices } from '@/features/prices/use-fiat-prices';
import { formatMoney } from '@/features/prices/format';
import { useToken } from '@/features/token/queries';
import { SafetyCard } from '@/features/token/safety-card';

/** A scanned Solana Pay request, shown before anything is paid. */
export default function Pay() {
  const { request } = useLocalSearchParams<{ request?: string }>();
  const parsed = typeof request === 'string' ? parsePayRequest(request) : undefined;
  if (!parsed) {
    return (
      <Screen>
        <Card>
          <Text style={text.body}>That is not a payment request Wandapay can read.</Text>
        </Card>
      </Screen>
    );
  }
  return <Request request={parsed} />;
}

function Request({ request }: { request: NonNullable<ReturnType<typeof parsePayRequest>> }) {
  const mint = request.splToken ?? SOL_MINT;
  const token = useToken(mint);
  const prices = useFiatPrices({ mints: [mint] });
  const price = prices.data?.prices[mint];
  const symbol = token.data?.token.symbol.toUpperCase() ?? (mint === SOL_MINT ? 'SOL' : 'token');
  const worth =
    request.amount && price && prices.data
      ? `${price.approximate ? '≈' : ''}${formatMoney(Number(request.amount) * price.price, prices.data.currency)}`
      : null;

  return (
    <Screen>
      <Card>
        <Text style={text.muted}>Payment request</Text>
        {request.label && <Text style={text.title}>{request.label}</Text>}
        {request.message && <Text style={text.body}>{request.message}</Text>}
        <Text style={text.heading} testID="pay-amount">
          {request.amount ? `${request.amount} ${symbol}` : `Any amount of ${symbol}`}
        </Text>
        {worth && <Text style={text.body}>{worth}</Text>}
        <Text style={text.muted}>To</Text>
        <Text selectable style={text.mono}>
          {request.recipient}
        </Text>
        <Text style={text.muted}>
          Paying from a scan is not switched on yet, so nothing will be sent. {PRICE_ATTRIBUTION}
        </Text>
      </Card>
      {isSolanaAddress(mint) && mint !== SOL_MINT && <SafetyCard mint={mint} />}
      <Button
        title="Check the token"
        variant="secondary"
        onPress={() => router.push({ pathname: '/token/[mint]', params: { mint } })}
      />
    </Screen>
  );
}
