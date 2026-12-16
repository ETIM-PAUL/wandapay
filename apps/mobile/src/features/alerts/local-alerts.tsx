import AsyncStorage from '@react-native-async-storage/async-storage';
import { type AlertPush, type AlertsResponse, describeAlert } from '@wandapay/shared';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useApi } from '@/features/api/use-api';

import { LOCAL_TOKEN_KEY } from './use-alerts';

const SHOWN_KEY = 'alerts.shown';
const EVERY_MS = 15_000;

/**
 * For a phone with no push service: while the app is running, looks for alerts that have gone off
 * and raises each one as a notification, once. Does nothing on phones that get push.
 */
export function LocalAlerts() {
  const api = useApi();

  useEffect(() => {
    let busy = false;
    async function check() {
      if (busy) return;
      busy = true;
      try {
        const token = await AsyncStorage.getItem(LOCAL_TOKEN_KEY);
        if (!token) return;
        const { alerts } = await api.get<AlertsResponse>('/v1/alerts', { 'x-device-token': token });
        const shown: string[] = JSON.parse((await AsyncStorage.getItem(SHOWN_KEY)) ?? '[]');
        for (const alert of alerts) {
          if (alert.firedAt === undefined || shown.includes(alert.id)) continue;
          const data: AlertPush = {
            alertId: alert.id,
            mint: alert.mint,
            side: alert.kind === 'price_below' ? 'buy' : 'sell',
          };
          await Notifications.scheduleNotificationAsync({
            content: {
              title: `${alert.symbol.toUpperCase()} alert`,
              body: `${describeAlert(alert)}. Tap to swap.`,
              data: { ...data },
            },
            trigger: { channelId: 'alerts' },
          });
          shown.push(alert.id);
          await AsyncStorage.setItem(SHOWN_KEY, JSON.stringify(shown.slice(-100)));
        }
      } catch {
        // Offline or a busy server: the next round tries again.
      } finally {
        busy = false;
      }
    }

    void check();
    const timer = setInterval(() => void check(), EVERY_MS);
    const resumed = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      clearInterval(timer);
      resumed.remove();
    };
  }, [api]);

  return null;
}
