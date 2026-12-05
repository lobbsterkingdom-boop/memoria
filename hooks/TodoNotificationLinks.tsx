import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router, useRootNavigationState } from 'expo-router';

export function TodoNotificationLinks() {
  const state = useRootNavigationState();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web' || !state?.key) return;
    let cancelled = false;
    let subscription: { remove: () => void } | undefined;
    void import('expo-notifications').then(async n => {
      const navigate = (response: import('expo-notifications').NotificationResponse | null) => {
        if (cancelled || !response?.notification.request.content.data?.memoriaTodo) return;
        const id = response.notification.request.identifier;
        if (handled.current === id) return;
        handled.current = id;
        router.push('/todos');
      };
      subscription = n.addNotificationResponseReceivedListener(navigate);
      navigate(await n.getLastNotificationResponseAsync());
    }).catch(() => { /* Notification capability errors are shown by the To-do settings. */ });
    return () => { cancelled = true; subscription?.remove(); };
  }, [state?.key]);
  return null;
}
