import TextRecognition from '@react-native-ml-kit/text-recognition';
import { readCameraText } from '@wandapay/shared';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { NfcUnavailable, readSticker } from '@/features/pay/nfc';
import { LookupCard, useTokenLookup } from '@/features/token/lookup';
import { colors, space, radius } from '@/theme';

export default function Scan() {
  const openToken = useCallback(
    (mint: string) => router.replace({ pathname: '/token/[mint]', params: { mint } }),
    [],
  );
  const openPayment = useCallback(
    (request: string) => router.replace({ pathname: '/pay', params: { request } }),
    [],
  );
  const lookup = useTokenLookup(openToken, openPayment);
  const [message, setMessage] = useState<string | null>(null);
  const [tapping, setTapping] = useState(false);

  /** Waits for an NFC sticker, then treats its link like a scanned code. */
  const tap = useCallback(async () => {
    setMessage(null);
    setTapping(true);
    try {
      const link = await readSticker();
      if (link) lookup.submit(link);
    } catch (error) {
      setMessage(
        error instanceof NfcUnavailable ? error.message : 'We could not read that sticker.',
      );
    } finally {
      setTapping(false);
    }
  }, [lookup]);

  /** A price goes to Price Lens, a ticker to the token lookup, and anything else says so. */
  const readText = useCallback(
    (raw: string) => {
      const scan = readCameraText(raw);
      if (scan.kind === 'price') {
        router.replace({
          pathname: '/lens',
          params: { amount: String(scan.price.amount), currency: scan.price.currency },
        });
      } else if (scan.kind === 'ticker') {
        lookup.submit(`$${scan.ticker}`);
      } else {
        setMessage('We could not find a price or a token name. Move closer and try again.');
      }
    },
    [lookup],
  );

  return (
    <Screen>
      <Camera
        // Paused while a result is on screen, so the same code is not read again and again.
        paused={lookup.busy || lookup.error !== null || lookup.payment !== null}
        onCode={lookup.submit}
        onText={readText}
        message={message}
        onAgain={() => {
          setMessage(null);
          lookup.reset();
        }}
      />
      <Button
        title={tapping ? 'Hold the phone to the sticker…' : 'Tap an NFC sticker'}
        variant="secondary"
        busy={tapping}
        onPress={() => void tap()}
        testID="tap-nfc"
      />
      <LookupCard lookup={lookup} title="Or paste it" />
    </Screen>
  );
}

function Camera({
  paused,
  onCode,
  onText,
  message,
  onAgain,
}: {
  paused: boolean;
  onCode: (value: string) => void;
  onText: (text: string) => void;
  message: string | null;
  onAgain: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const camera = useRef<CameraView>(null);
  const [reading, setReading] = useState(false);

  async function readTextOnScreen() {
    if (!camera.current || reading) return;
    setReading(true);
    try {
      // A small, unprocessed picture: it is only read for text, never kept or sent anywhere.
      const picture = await camera.current.takePictureAsync({
        quality: 0.5,
        skipProcessing: true,
        shutterSound: false,
      });
      const result = await TextRecognition.recognize(picture.uri);
      onText(result.text);
    } catch {
      onText('');
    } finally {
      setReading(false);
    }
  }

  if (!permission) return null;

  if (failed) {
    return (
      <Card>
        <Text style={text.muted}>The camera could not start. Paste the address instead.</Text>
      </Card>
    );
  }

  if (!permission.granted) {
    return (
      <Card>
        <Text style={text.heading}>Scan a code</Text>
        <Text style={text.muted}>
          Allow the camera to check a token before you buy it. Pictures are not saved.
        </Text>
        <Button
          title={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
          onPress={() =>
            void (permission.canAskAgain ? requestPermission() : Linking.openSettings())
          }
          testID="allow-camera"
        />
      </Card>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.frame}>
        <CameraView
          ref={camera}
          style={styles.camera}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={paused ? undefined : ({ data }) => onCode(data)}
          onMountError={() => setFailed(true)}
        />
      </View>
      {paused ? (
        <Button title="Scan again" variant="secondary" onPress={onAgain} />
      ) : (
        <>
          <Text style={[text.muted, styles.hint]}>
            Point at a token or payment QR code, or read a price tag.
          </Text>
          <Button
            title="Read a price or token name"
            variant="secondary"
            busy={reading}
            onPress={() => void readTextOnScreen()}
            testID="read-text"
          />
        </>
      )}
      {message && <Text style={text.error}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  frame: {
    height: 320,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  camera: { flex: 1 },
  hint: { textAlign: 'center' },
});
