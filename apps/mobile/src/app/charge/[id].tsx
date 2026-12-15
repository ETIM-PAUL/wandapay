import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { sharePayBlink } from '@/features/links/share';
import { QrCode } from '@/features/merchant/qr-code';
import { writeSticker } from '@/features/merchant/nfc-write';
import { useCharges } from '@/features/merchant/use-merchant';
import { NfcUnavailable } from '@/features/pay/nfc';
import { formatMoney } from '@/features/prices/format';
import { colors } from '@/theme';

/** The code a customer scans, which turns into a receipt the moment the payment lands. */
export default function ChargeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const charges = useCharges();
  const charge = charges.data?.charges.find((item) => item.id === id);
  const [message, setMessage] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);

  if (!charge) {
    return (
      <Screen>
        <Card>
          <Text style={text.muted}>Looking for this charge…</Text>
        </Card>
      </Screen>
    );
  }

  const paid = charge.paidAt !== undefined;
  const price = formatMoney(charge.fiat.amount, charge.fiat.currency);

  async function write() {
    if (!charge) return;
    setMessage(null);
    setWriting(true);
    try {
      setMessage(
        (await writeSticker(charge.link))
          ? 'Written. Customers can tap this sticker to pay.'
          : 'The sticker was not written. Try again, or use a different sticker.',
      );
    } catch (error) {
      setMessage(
        error instanceof NfcUnavailable ? error.message : 'We could not write the sticker.',
      );
    } finally {
      setWriting(false);
    }
  }

  return (
    <Screen>
      <Card>
        {charge.label && <Text style={text.muted}>{charge.label}</Text>}
        <Text style={styles.price}>{price}</Text>
        {paid ? (
          <Text style={styles.paid} testID="charge-paid">
            Paid · {charge.receivedUsdc} USDC received
          </Text>
        ) : (
          <Text style={text.muted}>Waiting for payment…</Text>
        )}
      </Card>
      {!paid && (
        <>
          <Card>
            <QrCode value={charge.link} />
            <Text style={[text.muted, styles.center]}>
              Scan with Wandapay or any Solana Pay wallet.
            </Text>
          </Card>
          <Button
            title={writing ? 'Hold a sticker to the back of the phone…' : 'Write to an NFC sticker'}
            variant="secondary"
            busy={writing}
            onPress={() => void write()}
            testID="write-nfc"
          />
          <Button
            title="Share as a Blink"
            variant="secondary"
            onPress={() => void sharePayBlink(charge.link, charge.label ?? null)}
            testID="share-blink"
          />
          {message && <Text style={text.muted}>{message}</Text>}
        </>
      )}
      {paid && charge.signature && (
        <Card>
          <Text style={text.muted}>Transaction</Text>
          <Text selectable style={text.mono}>
            {charge.signature}
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  price: { color: colors.text, fontSize: 40, fontWeight: '800' },
  paid: { color: colors.accent, fontSize: 18, fontWeight: '700' },
  center: { textAlign: 'center' },
});
