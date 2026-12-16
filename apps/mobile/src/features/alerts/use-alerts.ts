import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alert, AlertsResponse, CreateAlertRequest } from '@wandapay/shared';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { useApi } from '@/features/api/use-api';
import { requireIdentity } from '@/features/lock/confirm';

/** Why this phone cannot receive alerts, in words for the user. */
export class PushUnavailable extends Error {}

/**
 * Asks for permission and returns this phone's Firebase push token. The token is how the server
 * reaches the phone, and it also keeps the phone's alerts private to it.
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
    return token.data;
  } catch (error) {
    // Firebase needs Google Play services and a connection. Say what actually went wrong.
    const reason = error instanceof Error ? error.message : String(error);
    throw new PushUnavailable(`This phone could not register for push notifications: ${reason}`);
  }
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
