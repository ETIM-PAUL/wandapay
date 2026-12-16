import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type Alert,
  type AlertsResponse,
  type CreateAlertRequest,
  LOCAL_TOKEN_PREFIX,
} from '@wandapay/shared';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { useApi } from '@/features/api/use-api';
import { requireIdentity } from '@/features/lock/confirm';

/** Why this phone cannot receive alerts, in words for the user. */
export class PushUnavailable extends Error {}

/**
 * Asks for permission and returns the ID that keeps this phone's alerts private to it: its Firebase
 * push token, or a local ID where there is no push service.
 */
export async function getPushToken(): Promise<string> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Alerts',
      importance: AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) {
    throw new PushUnavailable('Turn on notifications for Wandapay in Settings to get alerts.');
  }
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    if (typeof token.data !== 'string') throw new Error('no token');
    await AsyncStorage.setItem(HAD_PUSH_KEY, 'yes');
    return token.data;
  } catch (error) {
    // A phone that has had push before is only failing for now: keep its identity.
    if (await AsyncStorage.getItem(HAD_PUSH_KEY)) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new PushUnavailable(`This phone could not register for push notifications: ${reason}`);
    }
    return localToken();
  }
}

const HAD_PUSH_KEY = 'alerts.hadPush';
export const LOCAL_TOKEN_KEY = 'alerts.localToken';

/** A private, random ID for a phone without Google's push service, such as most Huawei phones. */
async function localToken(): Promise<string> {
  const saved = await AsyncStorage.getItem(LOCAL_TOKEN_KEY);
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token =
    LOCAL_TOKEN_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await AsyncStorage.setItem(LOCAL_TOKEN_KEY, token);
  return token;
}

const DEVICE_HEADER = 'x-device-token';

export function useAlerts() {
  const api = useApi();
  return useQuery({
    queryKey: ['alerts'],
    queryFn: async () => {
      const token = await getPushToken();
      return api.get<AlertsResponse>('/v1/alerts', { [DEVICE_HEADER]: token });
    },
    retry: false,
    refetchInterval: 60_000,
  });
}

export function useCreateAlert() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (alert: Omit<CreateAlertRequest, 'deviceToken'>) => {
      await requireIdentity('Confirm to add this alert');
      return api.post<Alert>('/v1/alerts', { ...alert, deviceToken: await getPushToken() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
}

export function useDeleteAlert() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await requireIdentity('Confirm to delete this alert');
      return api.delete(`/v1/alerts/${id}`, { [DEVICE_HEADER]: await getPushToken() });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
}
