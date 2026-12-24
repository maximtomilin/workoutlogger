import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import type { TutorialPartId } from '../tutorial/parts';

// Accounts made before the tutorial existed are never shown the welcome screen
export const TUTORIAL_RELEASED_AT = '2026-12-25T00:00:00Z';

const RETRY_DELAYS_MS = [15_000, 60_000, 300_000];

type Progress = {
  offered: boolean; // the user started or skipped the tutorial
  finished: string[]; // part ids. Only grows, so copies from two devices can be combined.
};

// The copy on this device. `isNew` is remembered for when Supabase can't be reached.
type LocalCopy = Progress & { isNew: boolean };

// The parts of a Supabase user this needs
type Account = { id: string; created_at: string; user_metadata: Record<string, unknown> };

type TutorialState = Progress & {
  userId: string | null;
  isNew: boolean;
  showWelcome: boolean;
};

const signedOut: TutorialState = {
  userId: null,
  offered: false,
  finished: [],
  isNew: false,
  showWelcome: false,
};

export const useTutorialStore = create<TutorialState>(() => signedOut);

const storageKey = (userId: string) => `workoutlogger-tutorial-${userId}`;

function parseProgress(value: unknown): Progress {
  const { offered, finished } = (value ?? {}) as Partial<Record<keyof Progress, unknown>>;
  return {
    offered: offered === true,
    finished: Array.isArray(finished) ? finished.filter((id) => typeof id === 'string') : [],
  };
}

const combine = (a: Progress, b: Progress): Progress => ({
  offered: a.offered || b.offered,
  finished: [...new Set([...a.finished, ...b.finished])],
});

const isSame = (a: Progress, b: Progress) =>
  a.offered === b.offered &&
  a.finished.length === b.finished.length &&
  a.finished.every((id) => b.finished.includes(id));

async function readLocal(userId: string): Promise<LocalCopy | null> {
  try {
    const stored = await AsyncStorage.getItem(storageKey(userId));
    if (!stored) return null;
    const copy = JSON.parse(stored) as Partial<LocalCopy>;
    return { ...parseProgress(copy), isNew: copy.isNew === true };
  } catch (e) {
    console.warn('Could not read the tutorial progress', e);
    return null;
  }
}

async function writeLocal(): Promise<void> {
  const { userId, offered, finished, isNew } = useTutorialStore.getState();
  if (!userId) return;
  const copy: LocalCopy = { offered, finished, isNew };
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(copy));
  } catch (e) {
    console.warn('Could not keep the tutorial progress on this device', e);
  }
}

let opening: string | null = null; // who is signed in, also while their copy is still being read
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
let saving = false;
let saveAgain = false;

function stopRetrying(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  failures = 0;
}

// Call before showing the app to a user, so the welcome screen can come first. Without an
// `account` (Supabase can't be reached) only the copy on this device decides.
export async function openTutorial(userId: string, account: Account | null): Promise<void> {
  if (opening !== userId) closeTutorial();
  opening = userId;
  const known = account?.id === userId ? account : null;
  const remote = parseProgress(known?.user_metadata?.tutorial);
  const local = await readLocal(userId);
  if (opening !== userId) return; // signed out in the meantime

  const current = useTutorialStore.getState();
  const alreadyOpen = current.userId === userId;
  const progress = combine(alreadyOpen ? current : (local ?? parseProgress(null)), remote);
  const isNew = known
    ? Date.parse(known.created_at) >= Date.parse(TUTORIAL_RELEASED_AT)
    : alreadyOpen
      ? current.isNew
      : (local?.isNew ?? false);
  useTutorialStore.setState({
    userId,
    ...progress,
    isNew,
    // Never appears once the app is open, but goes away if another device was used
    showWelcome: isNew && !progress.offered && (!alreadyOpen || current.showWelcome),
  });

  // Without an account there is nothing to compare with: leave the copy as it was
  if (!known) return;
  await writeLocal();
  if (!isSame(progress, remote)) void save(); // an earlier save didn't get through
}

export function closeTutorial(): void {
  opening = null;
  stopRetrying();
  useTutorialStore.setState(signedOut);
}

export function markTutorialOffered(): void {
  update({ offered: true, finished: [] });
}

export function markPartFinished(id: TutorialPartId): void {
  update({ offered: true, finished: [id] });
}

function update(change: Progress): void {
  const current = useTutorialStore.getState();
  if (!current.userId) return;
  const progress = combine(current, change);
  if (isSame(progress, current)) return;
  useTutorialStore.setState({ ...progress, showWelcome: false });
  stopRetrying();
  void writeLocal().then(save);
}

// One save at a time. A change during a save makes it go round once more.
async function save(): Promise<void> {
  if (saving) {
    saveAgain = true;
    return;
  }
  const userId = useTutorialStore.getState().userId;
  if (!userId) return;
  saving = true;
  saveAgain = false;
  try {
    await saveToSupabase(userId);
    if (opening === userId) failures = 0;
  } catch (e) {
    if (opening === userId) {
      console.warn('Could not save the tutorial progress, trying again later', e);
      const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
      failures++;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void save(), delay);
    }
  } finally {
    saving = false;
    if (saveAgain) void save();
  }
}

async function saveToSupabase(userId: string): Promise<void> {
  // Get the latest first, so parts finished on another device are kept
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  // Never save one person's progress in someone else's account
  if (data.user.id !== userId || opening !== userId) return;

  const remote = parseProgress(data.user.user_metadata?.tutorial);
  const { offered, finished } = combine(useTutorialStore.getState(), remote);
  useTutorialStore.setState({ offered, finished });
  await writeLocal();
  if (opening !== userId || isSame({ offered, finished }, remote)) return;
  const result = await supabase.auth.updateUser({ data: { tutorial: { offered, finished } } });
  if (result.error) throw result.error;
}
