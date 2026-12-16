import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
  useFonts,
} from '@expo-google-fonts/instrument-sans';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { config } from '@/config';
import { createQueryClient, watchAppState } from '@/features/api/query-client';
import { LocalAlerts } from '@/features/alerts/local-alerts';
import { NotificationLinks } from '@/features/alerts/notification-links';
import { CurrencyProvider } from '@/features/currency/currency-provider';
import { AppLockProvider } from '@/features/lock/app-lock-provider';
import { LockGate } from '@/features/lock/lock-screen';
import { solanaCluster, WalletProvider } from '@/features/wallet/wallet-provider';
import { WidgetSync } from '@/features/widget/widget-sync';
import { colors, fonts } from '@/theme';

const queryClient = createQueryClient();
const cluster = solanaCluster(config.cluster, config.rpcUrl);

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.background,
    border: colors.border,
    primary: colors.accent,
    text: colors.text,
  },
};

export default function RootLayout() {
  useEffect(() => watchAppState(), []);
  const [fontsReady] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
    DMMono_400Regular,
    DMMono_500Medium,
  });
  // The splash screen stays up until the typeface is ready, so text never changes font.
  if (!fontsReady) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
        <WalletProvider cluster={cluster} identity={config.identity}>
          <WidgetSync />
          <NotificationLinks />
          <LocalAlerts />
          <AppLockProvider>
            <ThemeProvider value={navigationTheme}>
              <LockGate>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.text,
                    headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17 },
                    contentStyle: { backgroundColor: colors.background },
                  }}
                >
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="onboarding" />
                  <Stack.Screen
                    name="scan"
                    options={{ presentation: 'modal', headerShown: true, title: 'Scan' }}
                  />
                  <Stack.Screen
                    name="charge/[id]"
                    options={{ headerShown: true, title: 'Payment code' }}
                  />
                  <Stack.Screen name="lens" options={{ headerShown: true, title: 'Price Lens' }} />
                  <Stack.Screen name="pay" options={{ headerShown: true, title: 'Payment' }} />
                  <Stack.Screen name="alerts" options={{ headerShown: true, title: 'Alerts' }} />
                  <Stack.Screen
                    name="whatif/[mint]"
                    options={{ headerShown: true, title: 'What if' }}
                  />
                  <Stack.Screen
                    name="legal/[doc]"
                    options={{ headerShown: true, title: 'Privacy and terms' }}
                  />
                  <Stack.Screen name="rwa" options={{ headerShown: true, title: 'Real assets' }} />
                  <Stack.Screen name="swap/[mint]" options={{ headerShown: true, title: 'Swap' }} />
                  <Stack.Screen
                    name="token/[mint]"
                    options={{ headerShown: true, title: 'Token' }}
                  />
                </Stack>
              </LockGate>
              <StatusBar style="dark" />
            </ThemeProvider>
          </AppLockProvider>
        </WalletProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  );
}
