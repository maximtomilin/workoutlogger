import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import type { User } from '../types';
import { supabaseRemote } from './remote';
import type { Sql } from './sql';
import { WorkoutStore } from './store';
import { pullSnapshot, pushSessions } from './sync';
import { useSyncStatus } from './syncStatus';
import { OfflineError } from './types';

const USER_KEY = 'workoutlogger-user';
const PUSH_DELAY_MS = 1000; // groups quick taps into one upload
const RETRY_DELAYS_MS = [15_000, 60_000, 300_000];

type Account = {
  userId: string;
  database: Promise<SQLiteDatabase>;
  store: Promise<WorkoutStore>;
  close: () => void;
  timer: ReturnType<typeof setTimeout> | null;
  running: Promise<void> | null;
  pullWanted: boolean;
  runAgain: boolean;
  failures: number;
};

let account: Account | null = null;
let closing: Promise<void> = Promise.resolve();

const databaseName = (userId: string) => `workouts-${userId}.db`;

function toSql(db: SQLiteDatabase): Sql {
  return {
    exec: (source) => db.execAsync(source),
    run: (source, ...params) => db.runAsync(source, params),
    all: (source, ...params) => db.getAllAsync(source, params),
    transaction: (task) => db.withTransactionAsync(task),
  };
}

// The last signed-in user, so the app can open without a connection
export async function getRememberedUser(): Promise<User | null> {
  const stored = await AsyncStorage.getItem(USER_KEY);
  return stored ? (JSON.parse(stored) as User) : null;
}

// Each user has their own database file, so accounts sharing a phone never see each other's data
export function openAccount(user: User): void {
  AsyncStorage.setItem(USER_KEY, JSON.stringify(user)).catch((e: unknown) =>
    console.warn('Could not remember the signed-in user', e)
  );
  if (account?.userId === user.id) return;
  account?.close();

  const database = closing.then(() => openDatabaseAsync(databaseName(user.id)));
  const store = database.then(async (db) => {
    await db.execAsync('pragma journal_mode = wal');
    return WorkoutStore.open(toSql(db), randomUUID);
  });
  const network = addNetworkStateListener((state) => {
    if (state.isInternetReachable) void sync({ pull: true });
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') void sync({ pull: true });
  });
  const opened: Account = {
    userId: user.id,
    database,
    store,
    close: () => {
      network.remove();
      appState.remove();
      if (opened.timer) clearTimeout(opened.timer);
      if (account === opened) account = null;
    },
    timer: null,
    running: null,
    pullWanted: false,
    runAgain: false,
    failures: 0,
  };
  account = opened;
  store
    .then(updateStatus)
    .then(() => sync({ pull: true }))
    .catch((e: unknown) => console.error('Could not open the workout database', e));
}

// Unsent workouts stay on the phone and are sent when the same user signs in again
export async function closeAccount(): Promise<void> {
  await AsyncStorage.removeItem(USER_KEY);
  const old = account;
  if (!old) return closing;
  old.close();
  useSyncStatus.setState({ unsyncedWorkouts: 0, syncError: null });
  closing = (async () => {
    await old.running;
    const { total } = await (await old.store).countPending();
    await (await old.database).closeAsync();
    if (total === 0) await deleteDatabaseAsync(databaseName(old.userId));
  })().catch((e: unknown) => console.error('Could not close the workout database', e));
  return closing;
}

function requireAccount(): Account {
  if (!account) throw new Error('Sign in to see your workouts.');
  return account;
}

// For reading. On a new phone this waits for the first download.
export async function getStore(): Promise<WorkoutStore> {
  const store = await requireAccount().store;
  if (await store.hasDownloaded()) return store;
  await sync({ pull: true });
  if (await store.hasDownloaded()) return store;
  throw new Error('Connect to the internet once to download your workouts to this phone.');
}

// For changing a session: saves on the phone, then uploads in the background
// `pull` also downloads afterwards, for changes that affect plans or the streak.
export async function changeSession<T>(
  change: (store: WorkoutStore) => Promise<T>,
  { pull = false } = {}
): Promise<T> {
  const current = requireAccount();
  const store = await getStore();
  const result = await change(store);
  await updateStatus(store);
  if (pull) current.pullWanted = true;
  scheduleSync(current, PUSH_DELAY_MS);
  return result;
}

async function updateStatus(store: WorkoutStore): Promise<void> {
  const { finished, error } = await store.countPending();
  useSyncStatus.setState({ unsyncedWorkouts: finished, syncError: error });
}

function scheduleSync(target: Account, delay: number): void {
  if (account !== target) return;
  if (target.timer) clearTimeout(target.timer);
  target.timer = setTimeout(() => {
    target.timer = null;
    void sync();
  }, delay);
}

// Only one sync runs at a time. A request during a sync makes it go round once more.
export function sync({ pull = false } = {}): Promise<void> {
  const target = account;
  if (!target) return Promise.resolve();
  if (pull) target.pullWanted = true;
  if (target.running) {
    target.runAgain = true;
    return target.running;
  }
  target.running = (async () => {
    try {
      do {
        target.runAgain = false;
        await syncOnce(target);
      } while (target.runAgain && account === target);
      target.failures = 0;
    } catch (e) {
      if (!(e instanceof OfflineError)) console.warn('Sync failed', e);
      const delay = RETRY_DELAYS_MS[Math.min(target.failures, RETRY_DELAYS_MS.length - 1)];
      target.failures++;
      scheduleSync(target, delay);
    } finally {
      target.running = null;
    }
  })();
  return target.running;
}

async function syncOnce(target: Account): Promise<void> {
  const store = await target.store;
  if (!(await isOnline())) throw new OfflineError('No internet connection.');

  // Never send one person's workouts with someone else's sign-in
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== target.userId) throw new OfflineError('Not signed in.');

  await pushSessions(store, supabaseRemote);
  if (account === target) await updateStatus(store);
  if (target.pullWanted) {
    await pullSnapshot(store, supabaseRemote);
    target.pullWanted = false;
    useSyncStatus.setState((s) => ({ dataVersion: s.dataVersion + 1 }));
  }
}

export async function isOnline(): Promise<boolean> {
  const state = await getNetworkStateAsync();
  return state.isInternetReachable === true;
}

// For changes that are saved in Supabase first
export async function requireOnline(action: string): Promise<void> {
  if (!(await isOnline())) throw new Error(`You need an internet connection to ${action}.`);
}

// Values that Supabase calculates, such as the streak: the last known one is shown offline
export async function withCache<T>(key: string, load: () => Promise<T>): Promise<T> {
  const store = await requireAccount().store;
  if (await isOnline()) {
    try {
      const value = await load();
      await store.setCached(key, JSON.stringify(value));
      return value;
    } catch (e) {
      const cached = await store.getCached(key);
      if (cached === null) throw e;
      return JSON.parse(cached) as T;
    }
  }
  const cached = await store.getCached(key);
  if (cached === null) throw new Error('Connect to the internet to load this.');
  return JSON.parse(cached) as T;
}
