import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, Tabs } from 'expo-router';
import { type ColorValue, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/typography';

import { useCurrency } from '@/features/currency/currency-provider';
import { colors, space, radius } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    // The tab bar passes the tint colours set below, which are plain strings.
    return (
      <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />
    );
  };
}

/** Scan is reachable from every tab without being a tab itself. */
function ScanButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Scan"
      onPress={() => router.push('/scan')}
      style={styles.scan}
      testID="scan-button"
    >
      <Ionicons name="scan" size={18} color={colors.onAccent} />
      <Text style={styles.scanLabel}>Scan</Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const { ready, currency } = useCurrency();
  if (!ready) return null;
  if (!currency) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerRight: ScanButton,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Home', headerTitle: 'Wandapay', tabBarIcon: icon('home') }}
      />
      <Tabs.Screen name="markets" options={{ title: 'Markets', tabBarIcon: icon('stats-chart') }} />
      <Tabs.Screen name="rewind" options={{ title: 'Rewind', tabBarIcon: icon('sparkles') }} />
      <Tabs.Screen name="pay" options={{ title: 'Pay', tabBarIcon: icon('card') }} />
      <Tabs.Screen name="shop" options={{ title: 'Shop', tabBarIcon: icon('storefront') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: space.sm,
    marginRight: space.md,
  },
  scanLabel: { color: colors.onAccent, fontWeight: '700' },
});
