import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { DatabaseSync as Database } from 'node:sqlite';
import type { Sql } from '../src/offline/sql';
import type { Remote, SessionPayload, Snapshot } from '../src/offline/types';

export const USER = '00000000-0000-4000-8000-000000000001';
export const OTHER_USER = '00000000-0000-4000-8000-000000000002';

// The bundler doesn't know node:sqlite yet, so it is loaded at run time
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

export function openPhoneDatabase(): Sql {
  const db: Database = new DatabaseSync(':memory:');
  return {
    exec: async (source) => db.exec(source),
    run: async (source, ...params) => ({ changes: Number(db.prepare(source).run(...params).changes) }),
    all: async <T>(source: string, ...params: (string | number | null)[]) =>
      db.prepare(source).all(...params).map((row) => ({ ...row })) as T[],
    transaction: async (task) => {
      db.exec('begin');
      try {
        await task();
        db.exec('commit');
      } catch (e) {
        db.exec('rollback');
        throw e;
      }
    },
  };
}

// An empty Postgres with the parts of Supabase the migrations rely on, plus every migration
export async function openServer(): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
  `);
  const folder = join(__dirname, '../supabase/migrations');
  for (const file of readdirSync(folder).sort()) {
    await pg.exec(readFileSync(join(folder, file), 'utf8'));
  }
  await pg.query('insert into auth.users values ($1, $2), ($3, $4)', [
    USER, 'me@example.com', OTHER_USER, 'other@example.com',
  ]);
  return pg;
}

// Runs as a signed-in user, with row level security on
export function asUser<T>(pg: PGlite, sql: string, params: unknown[] = [], userId = USER): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('test.user_id', $1, true)`, [userId]);
    await tx.exec('set local role authenticated');
    return (await tx.query<T>(sql, params)).rows;
  });
}

export function remoteFor(pg: PGlite, userId = USER): Remote {
  return {
    async pushSession(payload: SessionPayload) {
      await asUser(pg, 'select public.sync_workout_session($1)', [payload], userId);
    },
    async fetchSnapshot() {
      const tables = [
        'exercises', 'workout_folders', 'workouts', 'workout_exercises', 'workout_exercise_originals',
        'workout_sessions', 'logged_sets', 'session_exercise_swaps',
      ];
      const snapshot: Record<string, unknown> = {};
      for (const table of tables) {
        const [{ rows }] = await asUser<{ rows: unknown }>(
          pg,
          `select coalesce(jsonb_agg(to_jsonb(t)), '[]') as rows from public.${table} t`,
          [],
          userId
        );
        snapshot[table] = rows;
      }
      return snapshot as Snapshot;
    },
  };
}
