import { Platform } from 'react-native';
import type { PersonalRecommendation, TodoTask } from '@/context/todos';
import { morningPlan } from '@/context/todos';

let queue: Promise<unknown> = Promise.resolve();
export const notificationsSupported = Platform.OS !== 'web';
export async function allowTodoNotifications() {
  if (!notificationsSupported) throw new Error('Benachrichtigungen bei geschlossener App sind hier nur in der Smartphone-App verfügbar, nicht in der Browser-Vorschau.');
  const n = await import('expo-notifications');
  if (Platform.OS === 'android') await n.setNotificationChannelAsync('memoria-todos', {
    name: 'Memoria Tagesübersicht', importance: n.AndroidImportance.DEFAULT,
  });
  let permission = await n.getPermissionsAsync();
  if (!permission.granted) permission = await n.requestPermissionsAsync();
  if (!permission.granted && permission.ios?.status !== n.IosAuthorizationStatus.PROVISIONAL) {
    throw new Error('Benachrichtigungen wurden nicht erlaubt. Du kannst sie in den Smartphone-Einstellungen für Memoria freigeben.');
  }
}
/** Serialize reconciliation, cancelling only notifications owned by this feature. */
export function syncTodoNotifications(tasks: TodoTask[], recommendations: PersonalRecommendation[], enabled: boolean): Promise<void> {
  const next = queue.catch(() => {}).then(async () => {
    if (!notificationsSupported) return;
    const n = await import('expo-notifications');
    const existing = await n.getAllScheduledNotificationsAsync();
    await Promise.all(existing.filter(v => v.identifier.startsWith('memoria-todos-')).map(v => n.cancelScheduledNotificationAsync(v.identifier)));
    if (!enabled) return;
    const permission = await n.getPermissionsAsync();
    if (!permission.granted && permission.ios?.status !== n.IosAuthorizationStatus.PROVISIONAL) {
      throw new Error('Die Benachrichtigungsberechtigung fehlt. Bitte prüfe die Smartphone-Einstellungen.');
    }
    n.setNotificationHandler({ handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }) });
    try {
      for (const item of morningPlan(tasks, recommendations)) {
        await n.scheduleNotificationAsync({
          identifier: item.id,
          content: { title: 'Memoria · Dein Tag', body: item.body, data: { memoriaTodo: true } },
          trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: item.date, channelId: 'memoria-todos' },
        });
      }
    } catch (error) {
      const partial = await n.getAllScheduledNotificationsAsync();
      await Promise.all(partial.filter(v => v.identifier.startsWith('memoria-todos-')).map(v => n.cancelScheduledNotificationAsync(v.identifier)));
      throw error;
    }
  });
  queue = next;
  return next;
}
