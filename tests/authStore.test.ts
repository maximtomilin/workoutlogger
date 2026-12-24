import { beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: 'u1', email: 'me@example.com' };
const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn() }));
const rpc = vi.hoisted(() => vi.fn());
const account = vi.hoisted(() => ({
  getRememberedUser: vi.fn(),
  openAccount: vi.fn(),
  closeAccount: vi.fn(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {} },
}));
vi.mock('../src/lib/supabase', () => ({ supabase: { auth, rpc } }));
vi.mock('../src/offline/account', () => account);

import { useAuthStore } from '../src/state/useAuthStore';

const noConnection = { data: { session: null }, error: new Error('Network request failed') };

beforeEach(() => {
  vi.resetAllMocks();
  account.closeAccount.mockResolvedValue(undefined);
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe() {} } } });
  rpc.mockResolvedValue({ error: null });
  useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: true, authError: null });
});

async function start() {
  useAuthStore.getState().initializeSession();
  await vi.waitFor(() => expect(auth.getSession).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 0));
  return useAuthStore.getState();
}

describe('opening the app', () => {
  it('stays signed in on Android without a connection', async () => {
    account.getRememberedUser.mockResolvedValue(user);
    auth.getSession.mockResolvedValue(noConnection);
    expect(await start()).toMatchObject({ user, isAuthenticated: true, isLoading: false });
    expect(account.openAccount).toHaveBeenCalledWith(user);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('signs out on Android when the sign-in is really gone', async () => {
    account.getRememberedUser.mockResolvedValue(user);
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await start()).toMatchObject({ user: null, isAuthenticated: false });
    expect(account.closeAccount).toHaveBeenCalled();
  });

  it('works as before on the web', async () => {
    account.getRememberedUser.mockResolvedValue(null);
    auth.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    expect(await start()).toMatchObject({ user, isAuthenticated: true, isLoading: false });
    expect(rpc).toHaveBeenCalledWith('claim_legacy_data');
  });

  it('shows the error on the web without a connection, as before', async () => {
    account.getRememberedUser.mockResolvedValue(null);
    auth.getSession.mockResolvedValue(noConnection);
    expect(await start()).toMatchObject({
      isAuthenticated: false,
      authError: 'Network request failed',
    });
  });
});
