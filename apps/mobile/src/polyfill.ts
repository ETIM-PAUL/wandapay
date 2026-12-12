import { install } from 'react-native-quick-crypto';

// Solana Kit needs WebCrypto (Ed25519, random values), which React Native lacks.
install();
