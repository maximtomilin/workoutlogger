import type { Db, Query } from './db.ts';

// Parents before the tables that refer to them
const TABLES = [
  'profiles',
  'user_streak_settings',
  'friend_requests',
  'friendships',
  'legacy_data_claim',
  'exercises',
  'workouts',
  'workout_exercises',
  'workout_exercise_originals',
  'workout_sessions',
  'logged_sets',
  'session_exercise_swaps',
];
const OWNED_TABLES = ['exercises', 'workouts', 'workout_sessions', 'logged_sets'];
const BATCH = 1000;

async function copyRows(target: Query, table: string, rows: unknown[]): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH) {
    await target.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [
      JSON.stringify(rows.slice(i, i + BATCH)),
    ]);
  }
}

async function columnsOf(db: Query, table: string): Promise<unknown[]> {
  const rows = await db.query(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`,
    [table]
  );
  return rows.map((row) => row.column_name);
}

// Copies every account and all data into an empty database. Only reads from Supabase, and copies
// everything or nothing. Returns the number of rows per table.
export async function importSupabase(source: Db, target: Db): Promise<Record<string, number>> {
  return source.transaction(async (from) => {
    await from.exec('set transaction isolation level repeatable read, read only');
    // Fail instead of silently leaving rows out when this login may not see everything
    await from.exec('set local row_security = off');

    return target.transaction(async (to) => {
      const [{ taken }] = await to.query('select exists (select 1 from auth.users) as taken');
      if (taken) throw new Error('This database already has accounts. Import into an empty one.');

      for (const table of OWNED_TABLES) {
        const [{ orphans }] = await from.query(
          `select count(*)::integer as orphans from public.${table} where owner_id is null`
        );
        if (orphans) throw new Error(`${orphans} rows in ${table} belong to nobody. Sign in to the current app first.`);
      }

      const counts: Record<string, number> = {};
      const users = await from.query(`
        select id, lower(email) as email, encrypted_password as password_hash,
          coalesce(raw_user_meta_data, '{}') as user_metadata, created_at::text as created_at
        from auth.users
        where deleted_at is null and email is not null
      `);
      const withoutPassword = users.filter((user) => !user.password_hash);
      if (withoutPassword.length) throw new Error(`${withoutPassword.length} accounts have no password.`);

      // Signing up normally creates these rows, but here they are copied
      await to.exec('alter table auth.users disable trigger user');
      await copyRows(to, 'auth.users', users);
      await to.exec('alter table auth.users enable trigger user');
      counts.users = users.length;

      await to.exec('delete from public.legacy_data_claim');
      for (const table of TABLES) {
        const rows = (await from.query(`select to_jsonb(t) as row from public.${table} t`)).map(({ row }) => row);
        // A column that only exists in Supabase would otherwise be dropped without a word
        const columns = await columnsOf(to, table);
        const unknown = (await columnsOf(from, table)).filter((column) => !columns.includes(column));
        if (unknown.length) throw new Error(`${table} has columns that are new here: ${unknown.join(', ')}.`);
        await copyRows(to, `public.${table}`, rows);
        const [{ copied }] = await to.query(`select count(*)::integer as copied from public.${table}`);
        if (copied !== rows.length) throw new Error(`Copied ${copied} of ${rows.length} rows of ${table}.`);
        counts[table] = rows.length;
      }
      return counts;
    });
  });
}
