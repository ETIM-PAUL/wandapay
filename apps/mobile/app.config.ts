import type { ExpoConfig } from 'expo/config';

// Public values only: everything in here ships inside the APK.
const VARIANTS = {
  dev: { name: 'Wandapay Dev', suffix: '.dev', scheme: 'wandapay-dev' },
  staging: { name: 'Wandapay Staging', suffix: '.staging', scheme: 'wandapay-staging' },
  prod: { name: 'Wandapay', suffix: '', scheme: 'wandapay' },
} as const;

// A build is a production build (mainnet, real money) unless APP_ENV says otherwise.
const appEnv = (process.env.APP_ENV || 'prod') as keyof typeof VARIANTS;
const variant = VARIANTS[appEnv];
if (!variant) throw new Error(`APP_ENV must be dev, staging or prod, got "${appEnv}"`);

// The emulator fallback is only for dev. A production build must name the real API, over https.
if (appEnv === 'prod' && !process.env.API_URL?.startsWith('https://')) {
  throw new Error('A prod build needs API_URL set to the https address of the production API');
}

const BACKGROUND = '#f8f8f8';

const config: ExpoConfig = {
  name: variant.name,
  slug: 'wandapay',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: variant.scheme,
  userInterfaceStyle: 'light',
  backgroundColor: BACKGROUND,
  android: {
    package: `com.wandapay.app${variant.suffix}`,
    adaptiveIcon: {
      backgroundColor: '#1f6b3a',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // Push needs the Firebase file for this app, which is not kept in git.
    ...(process.env.GOOGLE_SERVICES_FILE
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_FILE }
      : {}),
    // Solana Pay links ("solana:...") from other apps and web pages open Wandapay's payment screen.
    intentFilters: [
      {
        action: 'VIEW',
        category: ['BROWSABLE', 'DEFAULT'],
        data: [{ scheme: 'solana' }],
      },
    ],
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW'],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    ['expo-dev-client', { showMenuAtLaunch: false, skipOnboarding: true }],
    'expo-router',
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: BACKGROUND },
    ],
    'react-native-quick-crypto',
    ['expo-notifications', { defaultChannel: 'alerts' }],
    // Reads NFC stickers that hold a payment link.
    'react-native-nfc-manager',
    // The camera only reads codes: no photos are kept and nothing is recorded.
    [
      'expo-camera',
      {
        cameraPermission: 'Wandapay uses the camera to scan token and payment codes.',
        recordAudioAndroid: false,
      },
    ],
    // The home-screen widget, in two sizes. Android refreshes it every half hour at most.
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'BalanceSmall',
            label: `${variant.name} small`,
            description: 'Spendable balance and Scan',
            minWidth: '110dp',
            minHeight: '110dp',
            targetCellWidth: 2,
            targetCellHeight: 2,
            updatePeriodMillis: 30 * 60 * 1000,
          },
          {
            name: 'SalesSmall',
            label: `${variant.name} sales`,
            description: "Today's sales for your shop",
            minWidth: '110dp',
            minHeight: '110dp',
            targetCellWidth: 2,
            targetCellHeight: 2,
            updatePeriodMillis: 30 * 60 * 1000,
          },
          {
            name: 'BalanceLarge',
            label: `${variant.name} wide`,
            description: 'Spendable balance, total, top mover and Scan',
            minWidth: '250dp',
            minHeight: '110dp',
            targetCellWidth: 4,
            targetCellHeight: 2,
            updatePeriodMillis: 30 * 60 * 1000,
          },
        ],
      },
    ],
    // The dev build talks to the API on your computer over plain http. Other builds use https only.
    ['expo-build-properties', { android: { usesCleartextTraffic: appEnv === 'dev' } }],
  ],
  extra: {
    appEnv,
    // Swaps happen on mainnet. Prod is on mainnet; dev and staging are on devnet unless this says otherwise.
    solanaCluster: process.env.SOLANA_CLUSTER,
    supportEmail: process.env.SUPPORT_EMAIL,
    apiUrl: process.env.API_URL || 'http://10.0.2.2:3000',
    // Wallets show this to the user when the app asks to connect. Mobile Wallet Adapter
    // needs an absolute https URI; replace it once the Wandapay domain is settled.
    dappUri: process.env.DAPP_URI || 'https://wandapay.app',
  },
};

export default config;
