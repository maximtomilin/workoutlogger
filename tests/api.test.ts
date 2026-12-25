import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
    removeItem: async (key: string) => void storage.delete(key),
  },
}));

import { api, auth } from '../src/lib/api';

const user = { id: 'u1', email: 'me@example.com', created_at: '2026-01-01T00:00:00Z', user_metadata: {} };
let renewals = 0;
let answers: Record<string, (token: string | null) => Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const session = (expires_in = 900) =>
  json({ access_token: `token-${renewals}`, refresh_token: 'refresh', expires_in, user });

beforeEach(async () => {
  storage.clear();
  renewals = 0;
  answers = {
    '/auth/login': () => session(),
    '/auth/refresh': () => {
      renewals++;
      return session();
    },
    '/auth/logout': () => new Response(null, { status: 204 }),
    '/exercises': (token) => json([token]),
  };
  vi.stubGlobal('fetch', async (url: string, { headers }: { headers: Record<string, string> }) =>
    // The APK build sets the full address of the API
    answers[new URL(url, 'http://localhost').pathname.replace('/api', '')](headers.Authorization ?? null)
  );
  await auth.signIn('me@example.com', 'password');
});

const expire = () => {
  const [[key, value]] = storage;
  storage.set(key, JSON.stringify({ ...JSON.parse(value), expires_at: 0 }));
};

describe('staying signed in', () => {
  it('renews an expired sign-in once, also for several requests at the same time', async () => {
    expire();
    const results = await Promise.all([api.get('/exercises'), api.get('/exercises'), auth.getSessionUser()]);
    expect(results).toEqual([['Bearer token-1'], ['Bearer token-1'], user]);
    expect(renewals).toBe(1);
  });

  it('renews when the server says the token expired, for a wrong clock', async () => {
    answers['/exercises'] = (token) =>
      token === 'Bearer token-0' ? json({ message: 'expired' }, 401) : json([token]);
    expect(await api.get('/exercises')).toEqual(['Bearer token-1']);
  });

  it('keeps the sign-in when the server is down or answers with an error page', async () => {
    expire();
    const heard = vi.fn();
    const stop = auth.onChange(heard);
    for (const down of [
      () => { throw new TypeError('Failed to fetch'); },
      () => new Response('<html>Error 1033</html>', { status: 530 }),
      () => json({ message: 'Too many attempts.' }, 429),
    ]) {
      answers['/auth/refresh'] = down;
      await expect(auth.getSessionUser()).rejects.toThrow();
    }
    stop();
    expect(heard).not.toHaveBeenCalled();
    expect(storage.size).toBe(1);
  });

  it('ends it when the server no longer knows it', async () => {
    expire();
    answers['/auth/refresh'] = () => json({ message: 'expired' }, 401);
    const heard = vi.fn();
    const stop = auth.onChange(heard);
    expect(await auth.getSessionUser()).toBeNull();
    stop();
    expect(heard.mock.calls).toEqual([[null]]);
    expect(storage.size).toBe(0);
  });

  it('stays signed out when that happens during a renewal', async () => {
    expire();
    const renewal = auth.getSessionUser();
    await auth.signOut();
    await renewal;
    expect(storage.size).toBe(0);
  });
});

it("shows the server's explanation", async () => {
  answers['/exercises'] = () => json({ message: 'Enter a friend code.' }, 400);
  await expect(api.get('/exercises')).rejects.toMatchObject({ status: 400, message: 'Enter a friend code.' });
});
