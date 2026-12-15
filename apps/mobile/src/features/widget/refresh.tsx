import AsyncStorage from '@react-native-async-storage/async-storage';
import { type ChargesResponse, DEFAULT_CURRENCY, type WalletResponse } from '@wandapay/shared';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { config } from '../../config';
import { createApiClient } from '../api/api-client';
import { CURRENCY_STORAGE_KEY } from '../currency/currencies';
import { today } from '../merchant/sales';
import { BalanceWidget } from './balance-widget';
import { SalesWidget } from './sales-widget';
import { dayKey, toSalesView } from './sales-view';
import { toSnapshot, toView } from './widget-data';
import {
  readHidden,
  readSales,
  readShopToken,
  readSnapshot,
  readWallet,
  saveSales,
  saveSnapshot,
} from './widget-store';

export const WIDGET_NAMES = ['BalanceSmall', 'BalanceLarge', 'SalesSmall'];
/** A background task is stopped if it takes too long. */
const TIMEOUT_MS = 20_000;

/** The widget as it should look now, from what is saved on the phone. */
export async function savedWidget(name: string) {
  if (name === 'SalesSmall') {
    const [sales, hidden, currency] = await Promise.all([
      readSales(),
      readHidden(),
      AsyncStorage.getItem(CURRENCY_STORAGE_KEY),
    ]);
    return (
      <SalesWidget
        view={sales ? toSalesView(sales, hidden, Date.now(), currency ?? DEFAULT_CURRENCY) : null}
        message="Open the Shop tab in Wandapay once"
      />
    );
  }
  const [address, snapshot, hidden] = await Promise.all([
    readWallet(),
    readSnapshot(),
    readHidden(),
  ]);
  const view =
    address && snapshot?.address === address ? toView(snapshot, hidden, Date.now()) : null;
  return (
    <BalanceWidget
      wide={name === 'BalanceLarge'}
      view={view}
      message={address ? 'Reading your wallet…' : 'Open Wandapay to connect your wallet'}
    />
  );
}

/** Reads today's sales again, for the shop widget. Does nothing until the Shop tab has been opened. */
export async function fetchSales() {
  const token = await readShopToken();
  if (!token) return;
  const currency = (await AsyncStorage.getItem(CURRENCY_STORAGE_KEY)) ?? DEFAULT_CURRENCY;
  const api = createApiClient({
    baseUrl: config.apiUrl,
    currency,
    fetch: (input, init) => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      return fetch(input, { ...init, signal: abort.signal }).finally(() => clearTimeout(timer));
    },
  });
  try {
    const data = await api.get<ChargesResponse>('/v1/merchant/charges', {
      'x-device-token': token,
    });
    const now = Date.now();
    const day = today(data.charges, now);
    await saveSales({ ...day, day: dayKey(now), updatedAt: now });
  } catch (error) {
    console.warn('Could not refresh the sales widget', error);
  }
}

/** Reads balances again. On failure the last figures stay, with the time they were read. */
export async function fetchSnapshot() {
  const address = await readWallet();
  if (!address) return;
  const currency = (await AsyncStorage.getItem(CURRENCY_STORAGE_KEY)) ?? DEFAULT_CURRENCY;
  const api = createApiClient({
    baseUrl: config.apiUrl,
    currency,
    fetch: (input, init) => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      return fetch(input, { ...init, signal: abort.signal }).finally(() => clearTimeout(timer));
    },
  });
  try {
    const data = await api.get<WalletResponse>(`/v1/wallets/${address}?pnl=0`);
    // The wallet may have been disconnected while we waited.
    if ((await readWallet()) === address) await saveSnapshot(toSnapshot(data, Date.now()));
  } catch (error) {
    console.warn('Could not refresh the widget', error);
  }
}

/** Redraws every Wandapay widget on the home screen. */
export async function redrawWidgets() {
  await Promise.all(
    WIDGET_NAMES.map((widgetName) =>
      requestWidgetUpdate({ widgetName, renderWidget: () => savedWidget(widgetName) }),
    ),
  );
}
