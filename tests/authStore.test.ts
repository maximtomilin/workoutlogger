import { beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: 'u1', email: 'me@example.com' };
const auth = vi.hoisted(() => ({ getSessionUser: vi.fn(), onChange: vi.fn() }));
const account = vi.hoisted(() => ({
  getRememberedUser: vi.fn(),
  openAccount: vi.fn(),
  closeAccount: vi.fn(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {} },
}));
vi.mock('../src/lib/api', () => ({ auth }));
vi.mock('../src/offline/account', () => account);

import { useAuthStore } from '../src/state/useAuthStore';

const noConnection = new Error('The server could not be reached.');

beforeEach(() => {
  vi.resetAllMocks();
  account.closeAccount.mockResolvedValue(undefined);
  auth.onChange.mockReturnValue(() => {});
  useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: true, authError: null });
});

async function start() {
  useAuthStore.getState().initializeSession();
  await vi.waitFor(() => expect(auth.getSessionUser).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 0));
  return useAuthStore.getState();
}

describe('opening the app', () => {
  it('stays signed in on Android without a connection', async () => {
    account.getRememberedUser.mockResolvedValue(user);
    auth.getSessionUser.mockRejectedValue(noConnection);
    expect(await start()).toMatchObject({ user, isAuthenticated: true, isLoading: false });
    expect(account.openAccount).toHaveBeenCalledWith(user);
  });

  it('signs out on Android when the sign-in is really gone', async () => {
    account.getRememberedUser.mockResolvedValue(user);
    auth.getSessionUser.mockResolvedValue(null);
    expect(await start()).toMatchObject({ user: null, isAuthenticated: false });
    expect(account.closeAccount).toHaveBeenCalled();
  });

  it('works as before on the web', async () => {
    account.getRememberedUser.mockResolvedValue(null);
    auth.getSessionUser.mockResolvedValue({ ...user, created_at: '2026-01-01T00:00:00Z', user_metadata: {} });
    expect(await start()).toMatchObject({ user, isAuthenticated: true, isLoading: false });
  });

  it('shows the error on the web without a connection, as before', async () => {
    account.getRememberedUser.mockResolvedValue(null);
    auth.getSessionUser.mockRejectedValue(noConnection);
    expect(await start()).toMatchObject({
      isAuthenticated: false,
      authError: noConnection.message,
    });
  });
});
