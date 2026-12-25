import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from './db.ts';

// The app's tables and functions still live in supabase/migrations, so there is one copy of them
const FOLDERS = ['../migrations', '../../supabase/migrations'];

// Runs the migrations this database doesn't have yet, oldest first. Returns their names.
export async function migrate(db: Db): Promise<string[]> {
  await db.exec(`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `);
  const applied = new Set((await db.query('select name from public.schema_migrations')).map((r) => r.name));

  const pending = FOLDERS.flatMap((folder) => {
    const path = join(import.meta.dirname, folder);
    return readdirSync(path)
      .filter((name) => name.endsWith('.sql') && !applied.has(name))
      .map((name) => ({ name, path: join(path, name) }));
  }).sort((a, b) => (a.name < b.name ? -1 : 1));

  for (const { name, path } of pending) {
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync(path, 'utf8'));
      await tx.query('insert into public.schema_migrations (name) values ($1)', [name]);
    });
  }
  return pending.map(({ name }) => name);
}
