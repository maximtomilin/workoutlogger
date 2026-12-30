import { api } from '../lib/api';
import { restNotificationText, type RestNotification, type RestSet } from '../types/restTimer';

// Web version: a page can't schedule a notification, so the server sends one when the rest ends.
// On an iPhone this only exists in a web app that was added to the Home Screen.
const isSupported = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'PushManager' in window &&
  'serviceWorker' in navigator;

// One at a time, so that a cancel never overtakes the notification it should cancel
let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((e) => console.warn('Rest notification failed', e));
}

let serverKey: string | undefined;

async function getSubscription(): Promise<PushSubscription> {
  serverKey ??= (await api.get<{ key: string }>('/push/key')).key;
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  if (existing) {
    if (toBase64Url(existing.options.applicationServerKey) === serverKey) return existing;
    await existing.unsubscribe(); // made for a server with another key
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
}

function toBase64Url(key: ArrayBuffer | null): string {
  const text = String.fromCharCode(...new Uint8Array(key ?? new ArrayBuffer(0)));
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Call it directly from a tap, or the browser refuses to ask
export function askForRestNotifications(): void {
  if (!isSupported() || Notification.permission !== 'default') return;
  const answer = Notification.requestPermission();
  enqueue(async () => void (await answer));
}

export function scheduleRestNotification(rest: RestNotification): void {
  if (!isSupported()) return;
  enqueue(async () => {
    if (Notification.permission !== 'granted') return;
    const subscription = await getSubscription();
    const seconds = (rest.endsAt - Date.now()) / 1000;
    if (seconds <= 0) return;
    await api.put(`/sessions/${rest.sessionId}/rest-notifications/${rest.exerciseKey}`, {
      set_number: rest.setNumber,
      seconds,
      ...restNotificationText(rest.exerciseName),
      subscription: subscription.toJSON(),
    });
  });
}

// For one set, or for the whole session
export function cancelRestNotifications(sessionId: string, only?: RestSet): void {
  if (!isSupported() || Notification.permission !== 'granted') return;
  enqueue(() =>
    api.delete(
      `/sessions/${sessionId}/rest-notifications` +
        (only ? `/${only.exerciseKey}?set_number=${only.setNumber}` : '')
    )
  );
}
