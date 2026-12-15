import { router } from 'expo-router';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';

export default function Pay() {
  return (
    <Screen>
      <Card>
        <Text style={text.heading}>Pay a shop</Text>
        <Text style={text.body}>
          Tap the shop&apos;s sticker or scan its code. Pay with any token you hold, and the shop
          gets exact USDC.
        </Text>
        <Button title="Scan or tap to pay" onPress={() => router.push('/scan')} testID="pay-scan" />
      </Card>
    </Screen>
  );
}
