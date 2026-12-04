import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { type QueueReminder } from './queue-reminders';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const channelId = 'queue-reminders';

async function prepareChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Sıra Hatırlatmaları',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  }
}

export async function hasPhonePermission() {
  if (Platform.OS === 'web') return false;
  const result = await Notifications.getPermissionsAsync();
  return result.granted || result.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

export async function enablePhoneNotifications() {
  if (Platform.OS === 'web') return false;
  await prepareChannel();
  const current = await Notifications.getPermissionsAsync();
  if (!current.granted && current.canAskAgain) await Notifications.requestPermissionsAsync();
  return hasPhonePermission();
}

export async function showQueueNotification(notice: QueueReminder, stillActive: () => boolean) {
  if (!await hasPhonePermission() || !stillActive()) return;
  await prepareChannel();
  if (!stillActive()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: notice.id,
    content: {
      title: notice.title,
      body: notice.message,
      sound: 'default',
      data: { screen: 'notifications' },
    },
    trigger: Platform.OS === 'android' ? { channelId } : null,
  });
}

export function listenForNotificationPress(onPress: () => void) {
  if (Platform.OS === 'web') return () => {};
  const subscription = Notifications.addNotificationResponseReceivedListener(response => {
    if (response.notification.request.content.data?.screen === 'notifications') onPress();
  });
  return () => subscription.remove();
}
