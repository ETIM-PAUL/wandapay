import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card, Screen, text } from '@/components/screen';
import { LookupCard, useTokenLookup } from '@/features/token/lookup';
import { colors, space } from '@/theme';

export default function Scan() {
  const openToken = useCallback(
    (mint: string) => router.replace({ pathname: '/token/[mint]', params: { mint } }),
    [],
  );
  const lookup = useTokenLookup(openToken);

  return (
    <Screen>
      <Camera
        // Paused while a result is on screen, so the same code is not read again and again.
        paused={lookup.busy || lookup.error !== null || lookup.payment !== null}
        onCode={lookup.submit}
        onAgain={lookup.reset}
      />
      <LookupCard lookup={lookup} title="Or paste it" />
    </Screen>
  );
}

function Camera({
  paused,
  onCode,
  onAgain,
}: {
  paused: boolean;
  onCode: (value: string) => void;
  onAgain: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);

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
          style={styles.camera}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={paused ? undefined : ({ data }) => onCode(data)}
          onMountError={() => setFailed(true)}
        />
      </View>
      {paused ? (
        <Button title="Scan again" variant="secondary" onPress={onAgain} />
      ) : (
        <Text style={[text.muted, styles.hint]}>Point at a token or payment QR code.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  frame: {
    height: 320,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  camera: { flex: 1 },
  hint: { textAlign: 'center' },
});
