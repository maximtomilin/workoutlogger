import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { buildApp } from '../src/app.ts';
import { type Db, openDatabase, type Query, type Row } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';

export const JWT_SECRET = 'a-secret-that-is-only-used-in-tests-0123456789';
export const WEB_APP = 'https://app.example.com';

// An empty, migrated database. Uses Postgres inside Node.js, or a real server when
// TEST_DATABASE_URL points to one (it creates and removes its own databases there).
export async function openTestDatabase(): Promise<Db> {
  const db = process.env.TEST_DATABASE_URL ? await realPostgres(process.env.TEST_DATABASE_URL) : pglite();
  await migrate(db);
  return db;
}

function pglite(): Db {
  const pg = new PGlite();
  const wrap = (client: Pick<PGlite, 'query' | 'exec'>): Query => ({
    query: async (sql, params) => (await client.query<Row>(sql, params)).rows,
    exec: async (sql) => void (await client.exec(sql)),
  });
  return {
    ...wrap(pg),
    transaction: (task) => pg.transaction((tx) => task(wrap(tx as unknown as PGlite))),
    close: () => pg.close(),
  };
}

async function realPostgres(url: string): Promise<Db> {
  const admin = openDatabase(url);
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await admin.exec(`create database ${name}`);
  const own = new URL(url);
  own.pathname = `/${name}`;
  const db = openDatabase(own.href);
  return {
    ...db,
    close: async () => {
      await db.close();
      await admin.exec(`drop database ${name}`);
      await admin.close();
    },
  };
}

export const openApp = (db: Db): Promise<FastifyInstance> =>
  buildApp({ db, jwtSecret: JWT_SECRET, allowedOrigins: [WEB_APP] });

type Method = InjectOptions['method'];
export type Answer = { status: number; body: any };

export async function send(
  app: FastifyInstance,
  method: Method,
  url: string,
  { body, token, ip }: { body?: object; token?: string; ip?: string } = {}
): Promise<Answer> {
  const response = await app.inject({
    method,
    url: `/api${url}`,
    ...(body ? { payload: body } : {}),
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(ip ? { 'x-forwarded-for': ip } : {}),
    },
  });
  return { status: response.statusCode, body: response.body ? response.json() : undefined };
}

export type Client = {
  id: string;
  refreshToken: string;
  call(method: Method, url: string, body?: object): Promise<Answer>;
  // Like call, but fails the test when the API refuses
  ok(method: Method, url: string, body?: object): Promise<any>;
};

let visitors = 0;

export async function signUp(app: FastifyInstance, email: string): Promise<Client> {
  const ip = `203.0.113.${++visitors}`;
  const { status, body } = await send(app, 'POST', '/auth/register', { body: { email, password: 'correct horse' }, ip });
  if (status !== 201) throw new Error(`Could not sign up: ${JSON.stringify(body)}`);
  const call: Client['call'] = (method, url, payload) =>
    send(app, method, url, { body: payload, token: body.access_token, ip });
  return {
    id: body.user.id,
    refreshToken: body.refresh_token,
    call,
    async ok(method, url, payload) {
      const answer = await call(method, url, payload);
      if (answer.status >= 300) throw new Error(`${method} ${url}: ${answer.status} ${JSON.stringify(answer.body)}`);
      return answer.body;
    },
  };
}
