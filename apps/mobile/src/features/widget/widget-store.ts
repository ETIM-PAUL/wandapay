import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SalesSnapshot } from './sales-view';
import type { Snapshot } from './widget-data';

// The widget runs without the app's screens, so what it needs is kept here.
const WALLET = 'wandapay.widget.wallet';
const HIDDEN = 'wandapay.widget.hidden';
const SNAPSHOT = 'wandapay.widget.snapshot';
const SHOP_TOKEN = 'wandapay.widget.shop-token';
const SALES = 'wandapay.widget.sales';

export const readWallet = () => AsyncStorage.getItem(WALLET);

/** Forgets the last figures too when the wallet is disconnected. */
export async function saveWallet(address: string | null) {
  if (address) await AsyncStorage.setItem(WALLET, address);
  else await AsyncStorage.multiRemove([WALLET, SNAPSHOT]);
}

export const readHidden = async () => (await AsyncStorage.getItem(HIDDEN)) === '1';

export const saveHidden = (hidden: boolean) => AsyncStorage.setItem(HIDDEN, hidden ? '1' : '0');

export async function readSnapshot(): Promise<Snapshot | null> {
  const saved = await AsyncStorage.getItem(SNAPSHOT);
  return saved ? (JSON.parse(saved) as Snapshot) : null;
}

export const saveSnapshot = (snapshot: Snapshot) =>
  AsyncStorage.setItem(SNAPSHOT, JSON.stringify(snapshot));

/** The shop's push token, which is how the sales list is found. Saved when the Shop tab opens. */
export const readShopToken = () => AsyncStorage.getItem(SHOP_TOKEN);
export const saveShopToken = (token: string) => AsyncStorage.setItem(SHOP_TOKEN, token);

export async function readSales(): Promise<SalesSnapshot | null> {
  const saved = await AsyncStorage.getItem(SALES);
  return saved ? (JSON.parse(saved) as SalesSnapshot) : null;
}

export const saveSales = (sales: SalesSnapshot) =>
  AsyncStorage.setItem(SALES, JSON.stringify(sales));
