import type { RestNotification, RestSet } from '../types/restTimer';

// Only the Android app notifies when a rest ends. The web app just shows it on the screen.

export function askForRestNotifications(): void {}

export function scheduleRestNotification(_rest: RestNotification): void {}

export function cancelRestNotifications(_sessionId: string, _only?: RestSet): void {}
