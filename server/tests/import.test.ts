import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Db } from '../src/db.ts';
import { importSupabase } from '../src/importSupabase.ts';
import { migrate } from '../src/migrate.ts';
import { openApp, openTestDatabase, send } from './helpers.ts';

const MAX = '00000000-0000-4000-8000-000000000001';
const FRIEND = '00000000-0000-4000-8000-000000000002';

let source: Db;
let target: Db;

beforeAll(async () => {
  [source, target] = [await openTestDatabase(), await openTestDatabase()];
  // Make the first one look like Supabase
  await source.exec(`
    alter table auth.users drop constraint users_email_check;
    alter table auth.users rename column password_hash to encrypted_password;
    alter table auth.users rename column user_metadata to raw_user_meta_data;
    alter table auth.users add column deleted_at timestamptz;
  `);
  const hash = await bcrypt.hash('old password', 10);
  await source.query(
    `insert into auth.users (id, email, encrypted_password, raw_user_meta_data, created_at) values
       ($1, 'Max@example.com', $3, '{"tutorial": {"offered": true}}', '2026-11-08T11:37:09.497497Z'),
       ($2, 'friend@example.com', $3, '{}', now())`,
    [MAX, FRIEND, hash]
  );
  await source.exec(`
    update public.profiles set display_name = 'Max', friend_code = 'ABCDEF012345' where user_id = '${MAX}';
    update public.user_streak_settings
      set goal_mode = 'scheduled_days', days_of_week = '{1,3}', weekly_goal = 2 where user_id = '${MAX}';
    insert into public.friendships values ('${MAX}', '${FRIEND}', now());
    insert into public.exercises (name, muscle_target, owner_id)
      select 'Exercise ' || n, 'chest', '${MAX}' from generate_series(1, 1200) n;
    insert into public.workout_sessions (workout_name, completed_at, owner_id) values ('Push', now(), '${MAX}');
    insert into public.logged_sets (session_id, exercise_id, set_number, reps, weight_kg, owner_id)
      select s.id, e.id, 1, 8, 62.5, '${MAX}'
      from public.workout_sessions s, (select id from public.exercises limit 1) e;
  `);
});
afterAll(async () => {
  await source.close();
  await target.close();
});

it('stops without copying anything when some data belongs to nobody', async () => {
  await source.exec(`insert into public.workouts (name) values ('Orphan')`);
  await expect(importSupabase(source, target)).rejects.toThrow('belong to nobody');
  await source.exec(`delete from public.workouts`);
  expect(await target.query('select * from auth.users')).toEqual([]);
});

it('copies accounts and data exactly, and people keep their password', async () => {
  const counts = await importSupabase(source, target);
  expect(counts).toMatchObject({ users: 2, profiles: 2, exercises: 1200, logged_sets: 1, friendships: 1 });

  for (const table of ['profiles', 'user_streak_settings', 'exercises', 'workout_sessions', 'logged_sets']) {
    const content = `select md5(string_agg(t::text, '|' order by t::text)) as sum from public.${table} t`;
    expect(await target.query(content), table).toEqual(await source.query(content));
  }

  const app = await openApp(target);
  const { status, body } = await send(app, 'POST', '/auth/login', {
    body: { email: 'max@example.com', password: 'old password' },
  });
  expect(status).toBe(200);
  expect(body.user).toMatchObject({ id: MAX, user_metadata: { tutorial: { offered: true } } });
  const exercises = await send(app, 'GET', '/exercises', { token: body.access_token });
  expect(exercises.body).toHaveLength(1200);

  // New accounts still get a profile afterwards
  const created = await send(app, 'POST', '/auth/register', { body: { email: 'new@example.com', password: 'long enough' } });
  expect((await send(app, 'GET', '/profile', { token: created.body.access_token })).status).toBe(200);
  await app.close();
});

it('refuses to import twice', async () => {
  await expect(importSupabase(source, target)).rejects.toThrow('already has accounts');
});

it('runs each migration once', async () => {
  expect(await migrate(target)).toEqual([]);
});
