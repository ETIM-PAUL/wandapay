import { useEffect } from 'react';

import { useCurrency } from '@/features/currency/currency-provider';
import { useWallet } from '@/features/wallet/wallet-provider';

import { fetchSnapshot, redrawWidgets } from './refresh';
import { saveWallet } from './widget-store';

/** Keeps the widget on the wallet and currency the app is using. Draws nothing. */
export function WidgetSync() {
  const { account, restoring } = useWallet();
  const { ready, currency } = useCurrency();
  const address = account?.address ?? null;

  useEffect(() => {
    if (restoring || !ready) return;
    void (async () => {
      await saveWallet(address);
      await redrawWidgets();
      await fetchSnapshot();
      await redrawWidgets();
    })().catch((error: unknown) => console.warn('Could not update the widget', error));
  }, [address, currency, restoring, ready]);

  return null;
}
