import { type PropsWithChildren, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';

import { Button } from '@/components/button';
import { text } from '@/components/screen';
import { colors, space } from '@/theme';

import { useAppLock } from './app-lock-provider';

const FAILURE_TEXT = {
  cancelled: 'Unlock to see your money.',
  lockout: 'Too many tries. Wait a moment, or unlock with your PIN.',
  failed: 'That did not work. Try again.',
};

/**
 * Covers the whole app, balances included, until the user unlocks. The app stays mounted
 * underneath so the user returns to where they were, but screen readers cannot reach it.
 */
export function LockGate({ children }: PropsWithChildren) {
  const { status } = useAppLock();
  const covered = status === 'locked' || status === 'checking';

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {covered && <LockScreen />}
    </View>
  );
}

function LockScreen() {
  const { status, failure, unlock } = useAppLock();

  // Ask straight away each time the app locks.
  useEffect(() => {
    if (status === 'locked') void unlock();
  }, [status, unlock]);

  return (
    <View style={styles.overlay} accessibilityViewIsModal testID="lock-screen">
      <Text style={styles.logo}>Wandapay</Text>
      {status === 'locked' && (
        <View style={styles.actions}>
          <Text style={[text.muted, styles.center]}>
            {failure ? FAILURE_TEXT[failure] : 'Locked'}
          </Text>
          <Button title="Unlock" onPress={() => void unlock()} testID="unlock" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    gap: space.xl,
  },
  logo: { color: colors.accent, fontSize: 34, fontWeight: '800' },
  actions: { alignSelf: 'stretch', gap: space.md },
  center: { textAlign: 'center' },
});
