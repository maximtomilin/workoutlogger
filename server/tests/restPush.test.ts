import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generateRequestDetails } from 'web-push';
import { buildApp } from '../src/app.ts';
import type { Db } from '../src/db.ts';
import { pushKeys } from '../src/restPush.ts';
import { type Client, JWT_SECRET, openTestDatabase, send, signUp } from './helpers.ts';

let db: Db;
let app: FastifyInstance;
let me: Client;
let other: Client;
const sendPush = vi.fn(async () => {});

// A real key pair's public half, so that the message can be encrypted
const browser = {
  endpoint: 'https://web.push.apple.com/abc',
  expirationTime: null,
  keys: { p256dh: pushKeys('a browser').publicKey, auth: Buffer.alloc(16, 1).toString('base64url') },
};
const rest = (changes = {}) => ({
  set_number: 1, seconds: 0.2, title: 'Rest done', body: 'Next set', subscription: browser, ...changes,
});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(async () => {
  db = await openTestDatabase();
  app = await buildApp({ db, jwtSecret: JWT_SECRET, allowedOrigins: [], sendPush });
  me = await signUp(app, 'test.user@example.com');
  other = await signUp(app, 'other.user@example.com');
});
afterEach(() => sendPush.mockClear());
afterAll(async () => {
  await app.close();
  await db.close();
});

describe('rest notifications', () => {
  it('sends one when the rest ends, not before', async () => {
    const session = randomUUID();
    await me.ok('PUT', `/sessions/${session}/rest-notifications/${randomUUID()}`, rest());
    expect(sendPush).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(sendPush).toHaveBeenCalledOnce());
    const [to, message] = sendPush.mock.calls[0] as unknown as [object, string];
    expect(to).toEqual(browser);
    expect(JSON.parse(message)).toEqual({ title: 'Rest done', body: 'Next set', url: `/session/${session}` });
  });

  it('replaces the rest of the same exercise', async () => {
    const url = `/sessions/${randomUUID()}/rest-notifications/${randomUUID()}`;
    await me.ok('PUT', url, rest());
    await me.ok('PUT', url, rest({ set_number: 2, body: 'Second' }));
    await wait(400);
    expect(sendPush).toHaveBeenCalledOnce();
    expect(sendPush.mock.calls[0]).toContainEqual(expect.stringContaining('Second'));
  });

  it('cancels one set or a whole session, but never those of someone else', async () => {
    const session = `/sessions/${randomUUID()}/rest-notifications`;
    const [first, second] = [`${session}/${randomUUID()}`, `${session}/${randomUUID()}`];
    await me.ok('PUT', first, rest());
    await me.ok('PUT', second, rest());
    await me.ok('DELETE', `${first}?set_number=1`);
    await me.ok('DELETE', `${second}?set_number=2`); // another set than the running one
    await other.ok('DELETE', session);
    await wait(400);
    expect(sendPush).toHaveBeenCalledOnce();

    await me.ok('PUT', first, rest());
    await me.ok('PUT', second, rest());
    await me.ok('DELETE', session);
    await wait(400);
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('only calls known push services', async () => {
    const url = `/sessions/${randomUUID()}/rest-notifications/${randomUUID()}`;
    for (const endpoint of [
      'http://web.push.apple.com/a', 'https://web.push.apple.com:8443/a', 'https://192.168.0.1/', 'https://localhost/',
      'https://web.push.apple.com.example.com/', 'https://user@example.com/', 'nonsense',
    ]) {
      const answer = await me.call('PUT', url, rest({ subscription: { ...browser, endpoint } }));
      expect(answer.status, endpoint).toBe(400);
    }
  });

  it('needs a signed-in user and a sensible time', async () => {
    const url = `/sessions/${randomUUID()}/rest-notifications/${randomUUID()}`;
    expect((await send(app, 'PUT', url, { body: rest() })).status).toBe(401);
    expect((await me.call('PUT', url, rest({ seconds: 6000 }))).status).toBe(400);
    expect((await me.call('PUT', url, rest({ seconds: 0 }))).status).toBe(400);
  });

  it('has keys that stay the same and that the push library accepts', async () => {
    const keys = pushKeys(JWT_SECRET);
    expect((await me.ok('GET', '/push/key')).key).toBe(keys.publicKey);
    const { headers } = generateRequestDetails(browser, 'hello', {
      vapidDetails: { subject: 'https://example.com', ...keys },
    });
    expect(headers.Authorization).toContain(keys.publicKey);
  });
});
