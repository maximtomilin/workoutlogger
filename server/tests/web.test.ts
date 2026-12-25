import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import type { Db } from '../src/db.ts';
import { JWT_SECRET } from './helpers.ts';

const folder = mkdtempSync(join(tmpdir(), 'web-'));
let app: FastifyInstance;

beforeAll(async () => {
  for (const file of [
    'index.html', 'login.html', 'workout/index.html', 'workout/[id].html', '+not-found.html', 'sw.js',
    '_expo/static/js/web/entry-123.js', '.git/config',
  ]) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), file);
  }
  const db = { query: async () => [] } as unknown as Db;
  app = await buildApp({ db, jwtSecret: JWT_SECRET, allowedOrigins: [], webFolder: folder });
});
afterAll(async () => {
  await app.close();
  rmSync(folder, { recursive: true });
});

const get = async (url: string) => {
  const { statusCode, body, headers } = await app.inject(url);
  return { status: statusCode, body, cache: headers['cache-control'] };
};

it('opens every page directly, also after a refresh', async () => {
  const pages = {
    '/': 'index.html',
    '/login': 'login.html',
    '/login?from=home': 'login.html',
    '/workout': 'workout/index.html',
    '/workout/': 'workout/index.html',
    '/workout/0a1b': 'workout/[id].html',
  };
  for (const [url, body] of Object.entries(pages)) {
    expect(await get(url), url).toEqual({ status: 200, body, cache: 'no-cache' });
  }
});

it('lets browsers keep only the files that never change', async () => {
  expect((await get('/_expo/static/js/web/entry-123.js')).cache).toContain('immutable');
  expect((await get('/sw.js')).cache).toBe('no-cache');
  expect((await get('/api/health')).cache).toBe('no-store');
});

it('shows a page for a wrong address, and JSON in the API', async () => {
  expect(await get('/nothing/here/at-all')).toMatchObject({ status: 404, body: '+not-found.html' });
  expect(await get('/api/nothing')).toMatchObject({ status: 404, body: '{"message":"Not found."}' });
});

it('never sends hidden files or files from outside the folder', async () => {
  for (const url of ['/.git/config', '/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json']) {
    expect((await get(url)).status, url).toBeGreaterThanOrEqual(400);
  }
});
