import AsyncStorage from '@react-native-async-storage/async-storage';

// The web app and the API share one address, so "/api" is enough there. The Android app and a web
// app on another address, such as "npm run web", need the full one.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '/api';
const STORAGE_KEY = 'workoutlogger-session';
const TIMEOUT_MS = 30_000;
const RENEW_BEFORE_MS = 30_000;

export type AccountUser = {
  id: string;
  email: string;
  created_at: string;
  user_metadata: Record<string, unknown>;
};

type Session = {
  access_token: string;
  expires_at: number; // by this device's clock
  refresh_token: string;
  user: AccountUser;
};
type SessionAnswer = Omit<Session, 'expires_at'> & { expires_in: number };

export class ApiError extends Error {
  readonly status: number; // 0 when there was no answer

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Query = Record<string, string | number | undefined>;

async function send<T>(method: Method, path: string, body?: unknown, token?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let status: number;
  let text: string;
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    text = await response.text();
    status = response.status;
  } catch {
    throw new ApiError(0, 'The server could not be reached. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  let answer: unknown;
  try {
    answer = text ? JSON.parse(text) : undefined;
  } catch {
    // Not from the API, but for example Cloudflare's error page while the server is down
    throw new ApiError(status >= 500 ? status : 502, 'The server is not available right now. Try again later.');
  }
  if (status < 200 || status >= 300) {
    const message = (answer as { message?: unknown } | undefined)?.message;
    throw new ApiError(status, typeof message === 'string' ? message : 'Something went wrong on the server.');
  }
  return answer as T;
}

// --- Signing in ---

// Called with the user when the sign-in is renewed, and with null when it has ended
type Listener = (user: AccountUser | null) => void;
const listeners = new Set<Listener>();
let renewing: Promise<Session | null> | null = null;

async function readSession(): Promise<Session | null> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  return stored ? (JSON.parse(stored) as Session) : null;
}

async function saveSession({ expires_in, ...answer }: SessionAnswer): Promise<Session> {
  const session = { ...answer, expires_at: Date.now() + expires_in * 1000 };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

// One renewal at a time. Only the API saying so ends the sign-in, never a lost connection.
function renew(old: Session): Promise<Session | null> {
  renewing ??= (async () => {
    let answer: SessionAnswer | null;
    try {
      answer = await send<SessionAnswer>('POST', '/auth/refresh', { refresh_token: old.refresh_token });
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 401) throw e;
      answer = null;
    }
    // Signed out, or in as someone else, while waiting for the answer
    const current = await readSession();
    if (current?.refresh_token !== old.refresh_token) return current;

    if (answer) {
      const session = await saveSession(answer);
      for (const listener of listeners) listener(session.user);
      return session;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    for (const listener of listeners) listener(null);
    return null;
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

async function validSession(): Promise<Session | null> {
  const session = await readSession();
  if (!session || session.expires_at - RENEW_BEFORE_MS > Date.now()) return session;
  return renew(session);
}

export const auth = {
  async signUp(email: string, password: string): Promise<AccountUser> {
    return (await saveSession(await send('POST', '/auth/register', { email, password }))).user;
  },

  async signIn(email: string, password: string): Promise<AccountUser> {
    return (await saveSession(await send('POST', '/auth/login', { email, password }))).user;
  },

  async signOut(): Promise<void> {
    const session = await readSession();
    if (session) await send('POST', '/auth/logout', { refresh_token: session.refresh_token });
    await AsyncStorage.removeItem(STORAGE_KEY);
  },

  // The signed-in user as last seen on this device, or null when nobody is signed in. Fails when
  // the sign-in has to be renewed and the API can't be reached.
  async getSessionUser(): Promise<AccountUser | null> {
    return (await validSession())?.user ?? null;
  },

  // The latest version from the API
  getUser(): Promise<AccountUser> {
    return api.get('/auth/me');
  },

  updateMetadata(changes: Record<string, unknown>): Promise<AccountUser> {
    return api.patch('/auth/me', { user_metadata: changes });
  },

  onChange(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// --- Requests as the signed-in user ---

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const session = await validSession();
  if (!session) throw new ApiError(401, 'Sign in first.');
  try {
    return await send<T>(method, path, body, session.access_token);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    // Happens when this device's clock is wrong
    const renewed = await renew(session);
    if (renewed?.user.id !== session.user.id) throw e;
    return send<T>(method, path, body, renewed.access_token);
  }
}

function withQuery(path: string, query: Query = {}): string {
  const parts = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`);
  return parts.length > 0 ? `${path}?${parts.join('&')}` : path;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', withQuery(path, query)),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = void>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
};
