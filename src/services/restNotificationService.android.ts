import * as Notifications from 'expo-notifications';
import { restNotificationText, type RestNotification, type RestSet } from '../types/restTimer';

// Android version: the phone schedules the notification itself, so it works without a connection

const CHANNEL = 'rest-timer';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// One at a time, so that a cancel never overtakes the notification it should cancel
let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((e) => console.warn('Rest notification failed', e));
}

export function askForRestNotifications(): void {
  enqueue(async () => {
    // Android only shows the question once there is a channel
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Rest timer',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 200, 300],
    });
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) await Notifications.requestPermissionsAsync();
  });
}

export function scheduleRestNotification(rest: RestNotification): void {
  const { sessionId, exerciseKey, setNumber, exerciseName, endsAt } = rest;
  enqueue(async () => {
    // The next set was just done, so earlier notifications are old news
    await Notifications.dismissAllNotificationsAsync();
    await cancel(sessionId, (set) => set.exerciseKey === exerciseKey);
    if (endsAt <= Date.now() || !(await Notifications.getPermissionsAsync()).granted) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        ...restNotificationText(exerciseName),
        sound: true,
        data: { sessionId, exerciseKey, setNumber },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endsAt,
        channelId: CHANNEL,
        delivery: 'alarmClock', // others can come minutes late while the screen is off
      },
    });
  });
}

// For one set, or for the whole session
export function cancelRestNotifications(sessionId: string, only?: RestSet): void {
  enqueue(async () => {
    await cancel(
      sessionId,
      (set) => !only || (set.exerciseKey === only.exerciseKey && set.setNumber === only.setNumber)
    );
    if (!only) await Notifications.dismissAllNotificationsAsync();
  });
}

async function cancel(sessionId: string, matches: (set: RestSet) => boolean): Promise<void> {
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    const data = content.data as RestSet & { sessionId: string };
    if (data.sessionId === sessionId && matches(data)) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
  }
}
