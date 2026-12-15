import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { swapLinkFrom } from './link';

// Alerts show even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function open(response: Notifications.NotificationResponse | null | undefined) {
  const data = response?.notification.request.content.data;
  // A sale notification opens the shop's sales.
  if (data?.kind === 'sale') {
    router.push('/shop');
    return;
  }
  if (data?.kind === 'rewind' || data?.kind === 'moment') {
    router.push('/rewind');
    return;
  }
  const link = swapLinkFrom(response?.notification.request.content.data);
  if (link) {
    router.push({ pathname: '/swap/[mint]', params: { mint: link.mint, side: link.side } });
  }
}

/** Tapping an alert opens the swap for its token, ready to review. Renders nothing. */
export function NotificationLinks() {
  useEffect(() => {
    // The tap that launched the app from a closed state.
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
  return null;
}
