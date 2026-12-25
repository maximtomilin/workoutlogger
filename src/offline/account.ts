import type { User } from '../types';

// Offline support is only in the Android app: see account.android.ts. On other platforms the
// screens talk to the server directly and there is nothing to keep on the device.

export async function getRememberedUser(): Promise<User | null> {
  return null;
}

export function openAccount(_user: User): void {}

export async function closeAccount(): Promise<void> {}

export function withCache<T>(_key: string, load: () => Promise<T>): Promise<T> {
  return load();
}
