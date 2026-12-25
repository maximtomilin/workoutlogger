import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.ts';
import { JWT_SECRET, openApp, openTestDatabase, send, signUp, WEB_APP } from './helpers.ts';

let db: Db;
let app: FastifyInstance;

beforeAll(async () => {
  db = await openTestDatabase();
  app = await openApp(db);
});
afterAll(async () => {
  await app.close();
  await db.close();
});

const PASSWORD = 'correct horse';
const register = (email: string, password = PASSWORD, ip = '198.51.100.1') =>
  send(app, 'POST', '/auth/register', { body: { email, password }, ip });
const login = (email: string, password = PASSWORD, ip = '198.51.100.2') =>
  send(app, 'POST', '/auth/login', { body: { email, password }, ip });

const sign = (secret: string, expires: string, id = '00000000-0000-4000-8000-000000000001') =>
  new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id)
    .setExpirationTime(expires)
    .sign(new TextEncoder().encode(secret));

describe('signing up and in', () => {
  it('creates an account that can sign in, whatever the capitals in the email', async () => {
    const created = await register(' Max@Example.com ');
    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({ email: 'max@example.com', user_metadata: {} });

    const { status, body } = await login('MAX@example.com');
    expect(status).toBe(200);
    expect(body.user.id).toBe(created.body.user.id);
    expect((await send(app, 'GET', '/auth/me', { token: body.access_token })).body).toEqual(body.user);
  });

  it('never sends or stores the password itself', async () => {
    const { body } = await register('hash@example.com');
    expect(JSON.stringify(body)).not.toContain('password');
    const [row] = await db.query(`select password_hash from auth.users where email = 'hash@example.com'`);
    expect(row.password_hash).toMatch(/^\$2[aby]\$10\$/);
    const sessions = await db.query('select token_hash from auth.sessions');
    expect(sessions.map((s) => s.token_hash)).not.toContain(body.refresh_token);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await register('known@example.com');
    const wrong = await login('known@example.com', 'wrong password');
    expect(wrong.status).toBe(401);
    expect(await login('nobody@example.com')).toEqual(wrong);
  });

  it('refuses a second account, a bad email and a bad password', async () => {
    const ip = '198.51.100.3';
    await register('twice@example.com', PASSWORD, ip);
    expect((await register('Twice@example.com', PASSWORD, ip)).status).toBe(409);
    expect((await register('not an email', PASSWORD, ip)).status).toBe(400);
    expect((await register('short@example.com', '1234567', ip)).status).toBe(400);
    expect((await register('long@example.com', 'é'.repeat(37), ip)).status).toBe(400);
  });

  it('stops password guessing from one address, but not other people', async () => {
    const ip = '198.51.100.4';
    for (let i = 0; i < 10; i++) expect((await login('known@example.com', 'guess', ip)).status).toBe(401);
    expect((await login('known@example.com', PASSWORD, ip)).status).toBe(429);
    // A made-up address in front of the real one doesn't help
    expect((await login('known@example.com', PASSWORD, `192.0.2.1, ${ip}`)).status).toBe(429);
    expect((await login('known@example.com', PASSWORD, '198.51.100.5')).status).toBe(200);
  });
});

describe('staying signed in', () => {
  it('works again after an answer got lost, until signing out', async () => {
    const { refreshToken } = await signUp(app, 'stay@example.com');
    const refresh = () => send(app, 'POST', '/auth/refresh', { body: { refresh_token: refreshToken } });
    expect((await refresh()).status).toBe(200);
    const { body } = await refresh();
    expect((await send(app, 'GET', '/auth/me', { token: body.access_token })).status).toBe(200);

    expect((await send(app, 'POST', '/auth/logout', { body: { refresh_token: refreshToken } })).status).toBe(204);
    expect((await refresh()).status).toBe(401);
  });

  it('ends when it was not used for too long', async () => {
    const { id, refreshToken } = await signUp(app, 'expired@example.com');
    await db.query(`update auth.sessions set expires_at = now() - interval '1 minute' where user_id = $1`, [id]);
    expect((await send(app, 'POST', '/auth/refresh', { body: { refresh_token: refreshToken } })).status).toBe(401);
  });

  it('refuses missing, expired and forged tokens', async () => {
    const unsigned = `${btoa('{"alg":"none"}')}.${btoa('{"sub":"x","exp":9999999999}')}.`.replaceAll('=', '');
    const tokens = [
      undefined,
      'nonsense',
      unsigned,
      await sign(JWT_SECRET, '-1m'),
      await sign('another-secret-0123456789-0123456789-0123', '5m'),
    ];
    for (const token of tokens) {
      expect((await send(app, 'GET', '/exercises', { token })).status).toBe(401);
      expect((await send(app, 'GET', '/auth/me', { token })).status).toBe(401);
    }
  });
});

it('keeps other metadata when some is saved', async () => {
  const user = await signUp(app, 'metadata@example.com');
  await user.ok('PATCH', '/auth/me', { user_metadata: { other: 1, tutorial: { offered: false } } });
  const tutorial = { offered: true, finished: ['log'] };
  await user.ok('PATCH', '/auth/me', { user_metadata: { tutorial } });
  expect((await user.ok('GET', '/auth/me')).user_metadata).toEqual({ other: 1, tutorial });
});

it('lets only the web app read answers in a browser', async () => {
  const preflight = (origin: string) =>
    app.inject({
      method: 'OPTIONS',
      url: '/api/exercises',
      headers: { origin, 'access-control-request-method': 'POST' },
    });
  expect((await preflight(WEB_APP)).headers['access-control-allow-origin']).toBe(WEB_APP);
  expect((await preflight('https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
});
