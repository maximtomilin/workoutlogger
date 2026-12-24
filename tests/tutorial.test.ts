import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ServerUser = {
  id: string;
  email: string;
  created_at: string;
  user_metadata: Record<string, unknown>;
};

// One phone (`storage`) and one Supabase (`server`), so tests can restart the app or switch account
const phone = vi.hoisted(() => ({ storage: new Map<string, string>() }));
const server = vi.hoisted(() => ({
  users: new Map<string, unknown>(),
  signedInAs: null as string | null,
  online: true,
}));
const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  onAuthStateChange: vi.fn(),
}));
const services = vi.hoisted(() => ({ login: vi.fn(), logout: vi.fn(), registerAccount: vi.fn() }));
const account = vi.hoisted(() => ({
  getRememberedUser: vi.fn(),
  openAccount: vi.fn(),
  closeAccount: vi.fn(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => phone.storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.storage.set(key, value),
  },
}));
vi.mock('../src/lib/supabase', () => ({
  supabase: { auth, rpc: async () => ({ error: null }) },
}));
vi.mock('../src/offline/account', () => account);
vi.mock('../src/services/authService', () => services);

import { useAuthStore } from '../src/state/useAuthStore';
import {
  closeTutorial,
  markPartFinished,
  markTutorialOffered,
  TUTORIAL_RELEASED_AT,
  useTutorialStore,
} from '../src/state/useTutorialStore';

const NEW = new Date(Date.parse(TUTORIAL_RELEASED_AT) + 86_400_000).toISOString();
const OLD = new Date(Date.parse(TUTORIAL_RELEASED_AT) - 86_400_000).toISOString();
const offline = { message: 'Network request failed' };

const serverUser = (id: string) => server.users.get(id) as ServerUser;
const saved = (id: string) => serverUser(id).user_metadata.tutorial;
const tutorial = () => useTutorialStore.getState();

function addUser(id: string, created_at: string, user_metadata: Record<string, unknown> = {}) {
  server.users.set(id, { id, email: `${id}@example.com`, created_at, user_metadata });
}

let authEvent: (event: string, session: { user: ServerUser } | null) => void;

function resetApp() {
  closeTutorial();
  useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: true, authError: null });
}

async function signIn(id: string) {
  server.signedInAs = id;
  await useAuthStore.getState().login(`${id}@example.com`, 'password');
}

// Opens the app again with whoever was signed in. On Android it remembers the user.
async function restart({ android = false } = {}) {
  resetApp();
  const id = server.signedInAs;
  account.getRememberedUser.mockResolvedValue(
    android && id ? { id, email: `${id}@example.com` } : null
  );
  useAuthStore.getState().initializeSession();
  await vi.waitFor(() => expect(useAuthStore.getState().isLoading).toBe(false));
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  phone.storage.clear();
  server.users.clear();
  server.signedInAs = null;
  server.online = true;

  auth.getSession.mockImplementation(async () =>
    server.online
      ? { data: { session: server.signedInAs ? { user: serverUser(server.signedInAs) } : null }, error: null }
      : { data: { session: null }, error: new Error(offline.message) }
  );
  auth.getUser.mockImplementation(async () =>
    server.online
      ? { data: { user: serverUser(server.signedInAs!) }, error: null }
      : { data: { user: null }, error: offline }
  );
  auth.updateUser.mockReset().mockImplementation(async ({ data }: { data: object }) => {
    if (!server.online) return { data: { user: null }, error: offline };
    const user = serverUser(server.signedInAs!);
    server.users.set(user.id, { ...user, user_metadata: { ...user.user_metadata, ...data } });
    return { data: {}, error: null };
  });
  auth.onAuthStateChange.mockImplementation((listener: typeof authEvent) => {
    authEvent = listener;
    return { data: { subscription: { unsubscribe() {} } } };
  });
  services.login.mockImplementation(async (email: string) => ({ id: email.split('@')[0], email }));
  services.logout.mockImplementation(async () => {
    server.signedInAs = null;
  });
  account.closeAccount.mockResolvedValue(undefined);
  resetApp();
});

afterEach(() => {
  closeTutorial();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('who sees the welcome screen', () => {
  it('shows it to a new account, before the app is shown', async () => {
    addUser('ann', NEW);
    server.signedInAs = 'ann';
    services.registerAccount.mockResolvedValue({
      user: { id: 'ann', email: 'ann@example.com' },
      requiresEmailConfirmation: false,
    });
    const shown: boolean[] = [];
    const stop = useAuthStore.subscribe((s) => s.isAuthenticated && shown.push(tutorial().showWelcome));
    await useAuthStore.getState().register('ann@example.com', 'password');
    stop();
    expect(shown[0]).toBe(true);
  });

  it('shows it after the link in the confirmation email', async () => {
    addUser('ann', NEW);
    server.signedInAs = 'ann'; // the link signs in while the app opens
    await restart();
    expect(tutorial().showWelcome).toBe(true);
  });

  it('waits until the user signs in when the email is not confirmed yet', async () => {
    addUser('ann', NEW);
    services.registerAccount.mockResolvedValue({
      user: { id: 'ann', email: 'ann@example.com' },
      requiresEmailConfirmation: true,
    });
    await useAuthStore.getState().register('ann@example.com', 'password');
    expect(tutorial()).toMatchObject({ userId: null, showWelcome: false });
  });

  it('shows it when the sign-in is renewed while the app opens', async () => {
    addUser('ann', NEW);
    useAuthStore.getState().initializeSession();
    authEvent('TOKEN_REFRESHED', { user: serverUser('ann') });
    await vi.waitFor(() => expect(useAuthStore.getState().isAuthenticated).toBe(true));
    expect(tutorial().showWelcome).toBe(true);
  });

  it('never shows it to an older account', async () => {
    addUser('ann', OLD);
    await signIn('ann');
    expect(tutorial()).toMatchObject({ userId: 'ann', showWelcome: false });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('shows it again if the app was closed without choosing', async () => {
    addUser('ann', NEW);
    await signIn('ann');
    await restart();
    expect(tutorial().showWelcome).toBe(true);
  });

  it('does not show it again after skipping', async () => {
    addUser('ann', NEW);
    await signIn('ann');
    markTutorialOffered();
    expect(tutorial().showWelcome).toBe(false);
    await vi.waitFor(() => expect(saved('ann')).toEqual({ offered: true, finished: [] }));
    await restart();
    expect(tutorial().showWelcome).toBe(false);
  });
});

describe('a second device', () => {
  it('knows what was done on the first one', async () => {
    addUser('ann', NEW);
    await signIn('ann');
    markPartFinished('create');
    await vi.waitFor(() => expect(saved('ann')).toEqual({ offered: true, finished: ['create'] }));

    phone.storage.clear();
    resetApp();
    await signIn('ann');
    expect(tutorial()).toMatchObject({ showWelcome: false, finished: ['create'] });
  });

  it('keeps parts that were finished on both, and other metadata', async () => {
    addUser('ann', NEW, { theme: 'x' });
    await signIn('ann');
    // Finished on the other device after this one signed in
    serverUser('ann').user_metadata.tutorial = { offered: true, finished: ['friends'] };
    markPartFinished('log');
    await vi.waitFor(() => expect(auth.updateUser).toHaveBeenCalled());
    expect(serverUser('ann').user_metadata).toEqual({
      theme: 'x',
      tutorial: { offered: true, finished: ['log', 'friends'] },
    });
    expect(tutorial().finished).toEqual(['log', 'friends']);
  });
});

describe('without a connection', () => {
  it('does not show the welcome screen when nothing is known about the account', async () => {
    addUser('ann', NEW);
    server.signedInAs = 'ann';
    server.online = false;
    await restart({ android: true });
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(tutorial()).toMatchObject({ userId: 'ann', showWelcome: false });
  });

  it('does not put the welcome screen over an open app when the account turns out to be new', async () => {
    addUser('ann', NEW);
    server.signedInAs = 'ann';
    await restart({ android: true });
    expect(tutorial()).toMatchObject({ isNew: true, showWelcome: false });
    await restart({ android: true });
    expect(tutorial().showWelcome).toBe(true);
  });

  it('keeps progress on the phone and saves it later', async () => {
    addUser('ann', NEW);
    await signIn('ann');
    server.online = false;
    markPartFinished('goal');
    await vi.waitFor(() => expect(auth.getUser).toHaveBeenCalled());
    await restart({ android: true });
    expect(tutorial()).toMatchObject({ showWelcome: false, finished: ['goal'] });

    server.online = true;
    await restart({ android: true });
    await vi.waitFor(() => expect(saved('ann')).toEqual({ offered: true, finished: ['goal'] }));
  });

  it('tries again by itself while the app stays open', async () => {
    addUser('ann', NEW);
    await signIn('ann');
    server.online = false;
    markTutorialOffered();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(saved('ann')).toBeUndefined();
    server.online = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(saved('ann')).toEqual({ offered: true, finished: [] });
  });
});

describe('two accounts on one phone', () => {
  it('keeps their progress apart', async () => {
    addUser('ann', NEW);
    addUser('bob', NEW);
    await signIn('ann');
    markPartFinished('create');
    await vi.waitFor(() => expect(saved('ann')).toBeDefined());
    await useAuthStore.getState().logout();
    expect(tutorial()).toMatchObject({ userId: null, finished: [] });

    await signIn('bob');
    expect(tutorial()).toMatchObject({ userId: 'bob', showWelcome: true, finished: [] });
    expect(saved('bob')).toBeUndefined();
  });

  it('never saves unsent progress in the other account', async () => {
    addUser('ann', NEW);
    addUser('bob', NEW);
    await signIn('ann');
    server.online = false;
    markPartFinished('create');
    await vi.advanceTimersByTimeAsync(0);
    await useAuthStore.getState().logout();
    server.online = true;
    await signIn('bob');
    await vi.advanceTimersByTimeAsync(600_000);
    expect(saved('bob')).toBeUndefined();

    await useAuthStore.getState().logout();
    await signIn('ann');
    await vi.advanceTimersByTimeAsync(0);
    expect(saved('ann')).toEqual({ offered: true, finished: ['create'] });
  });
});
