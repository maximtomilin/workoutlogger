import { expect, it } from 'vitest';
import { openTestDatabase } from './helpers.ts';

// The database in Docker publishes every table for the live copy on the phone. Postgres then refuses
// to change or delete rows in a table without a primary key, so that would break the app itself.
it('gives every table a primary key', async () => {
  const db = await openTestDatabase();
  const missing = await db.query(`
    select c.oid::regclass::text as table_name from pg_class c
    where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace)
      and not exists (select 1 from pg_index i where i.indrelid = c.oid and i.indisprimary)
  `);
  await db.close();
  expect(missing).toEqual([]);
});
