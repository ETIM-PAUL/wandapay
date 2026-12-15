import { router } from 'expo-router';
import { useCallback } from 'react';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { TokenSearch } from '@/features/token/search';

export default function Markets() {
  const openToken = useCallback(
    (mint: string) => router.push({ pathname: '/token/[mint]', params: { mint } }),
    [],
  );

  return (
    <Screen>
      <TokenSearch onOpen={openToken} />
      <Card>
        <Text style={text.heading}>Stocks and real assets</Text>
        <Text style={text.muted}>Tokenized shares, funds, treasuries and gold on Solana.</Text>
        <Button title="See them" variant="secondary" onPress={() => router.push('/rwa')} />
      </Card>
      <Card>
        <Text style={text.heading}>Alerts</Text>
        <Text style={text.muted}>Price, liquidity and holder alerts, with a one-tap swap.</Text>
        <Button title="My alerts" variant="secondary" onPress={() => router.push('/alerts')} />
      </Card>
    </Screen>
  );
}
