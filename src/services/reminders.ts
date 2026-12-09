import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Reminder } from '@/data/store';

const BODY: Record<Reminder['id'], string> = {
  breakfast: 'Snap breakfast before the first bite.',
  lunch: 'Lunch time. A quick photo keeps today accurate.',
  dinner: 'Log dinner to close out the day.',
  water: 'Time for a glass of water.',
  'weigh-in': 'Step on the scale before breakfast.',
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Asks once. Returns false when notifications are off, so the UI can explain how to turn them on. */
export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replace every scheduled reminder with the enabled ones, each repeating daily at its local time. */
export async function syncReminders(reminders: Reminder[]): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Meal and weigh-in reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }
  for (const r of reminders.filter((x) => x.enabled)) {
    await Notifications.scheduleNotificationAsync({
      identifier: `reminder-${r.id}`,
      content: { title: r.label, body: BODY[r.id], data: { url: r.id === 'weigh-in' ? '/weigh-in' : r.id === 'water' ? '/' : '/scan' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r.hour, minute: r.minute, channelId: 'reminders' },
    });
  }
}

export const formatTime = (hour: number, minute: number) =>
  new Date(2000, 0, 1, hour, minute).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
