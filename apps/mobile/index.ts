// The crypto polyfill must load before Solana Kit or the wallet SDK.
import './src/polyfill';
// Registered here so the home-screen widget can refresh while the app is closed.
import './src/features/widget/register';
import 'expo-router/entry';
