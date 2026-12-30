import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stands in for the phone's list of scheduled notifications
const phone = vi.hoisted(() => ({
  granted: true,
  asked: 0,
  scheduled: [] as { identifier: string; content: any; trigger: any }[],
}));
vi.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: () => {},
  setNotificationChannelAsync: async () => {},
  dismissAllNotificationsAsync: async () => {},
  getPermissionsAsync: async () => ({ granted: phone.granted, canAskAgain: true }),
  requestPermissionsAsync: async () => void phone.asked++,
  getAllScheduledNotificationsAsync: async () => [...phone.scheduled],
  scheduleNotificationAsync: async (request: any) =>
    void phone.scheduled.push({ identifier: String(Math.random()), ...request }),
  cancelScheduledNotificationAsync: async (identifier: string) => {
    phone.scheduled = phone.scheduled.filter((n) => n.identifier !== identifier);
  },
}));

import {
  askForRestNotifications,
  cancelRestNotifications,
  scheduleRestNotification,
} from '../src/services/restNotificationService.android';

const endsAt = Date.now() + 60_000;
const rest = (exerciseKey: string, setNumber: number, sessionId = 's1') =>
  scheduleRestNotification({ sessionId, exerciseKey, setNumber, exerciseName: 'Bench press', endsAt });
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const waiting = () =>
  phone.scheduled.map(({ content: { data } }) => `${data.sessionId} ${data.exerciseKey} ${data.setNumber}`);

beforeEach(() => {
  Object.assign(phone, { granted: true, asked: 0, scheduled: [] });
});

describe('rest notifications on Android', () => {
  it('schedules one at the end of the rest', async () => {
    rest('bench', 1);
    await settle();
    expect(phone.scheduled).toMatchObject([
      {
        content: { title: 'Rest done', body: 'Time for your next set of Bench press.' },
        trigger: { type: 'date', date: endsAt, channelId: 'rest-timer', delivery: 'alarmClock' },
      },
    ]);
  });

  it('keeps one for each exercise', async () => {
    rest('bench', 1);
    rest('bench', 2);
    rest('fly', 1);
    await settle();
    expect(waiting()).toEqual(['s1 bench 2', 's1 fly 1']);
  });

  it('cancels right after scheduling, only for the set or session it is about', async () => {
    rest('bench', 2);
    rest('fly', 1);
    rest('squat', 1, 's2');
    cancelRestNotifications('s1', { exerciseKey: 'bench', setNumber: 1 });
    await settle();
    expect(waiting()).toHaveLength(3);
    cancelRestNotifications('s1', { exerciseKey: 'bench', setNumber: 2 });
    await settle();
    expect(waiting()).toEqual(['s1 fly 1', 's2 squat 1']);
    cancelRestNotifications('s1');
    await settle();
    expect(waiting()).toEqual(['s2 squat 1']);
  });

  it('asks for permission, and schedules nothing without it', async () => {
    phone.granted = false;
    askForRestNotifications();
    rest('bench', 1);
    await settle();
    expect(phone.asked).toBe(1);
    expect(phone.scheduled).toEqual([]);
  });
});
