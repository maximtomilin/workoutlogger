import { readFileSync } from 'node:fs';
import { openDatabase } from './db.ts';
import { importSupabase } from './importSupabase.ts';
import { migrate } from './migrate.ts';

const { DATABASE_URL, SUPABASE_DB_URL, SUPABASE_CA_FILE } = process.env;
if (!DATABASE_URL || !SUPABASE_DB_URL || !SUPABASE_CA_FILE) {
  throw new Error('Add DATABASE_URL, SUPABASE_DB_URL and SUPABASE_CA_FILE to server/.env.');
}
// The certificate proves this really is Supabase before the password and data are sent
const source = openDatabase(SUPABASE_DB_URL, { max: 1, ssl: { ca: readFileSync(SUPABASE_CA_FILE, 'utf8') } });
const target = openDatabase(DATABASE_URL);
try {
  await migrate(target);
  console.table(await importSupabase(source, target));
} finally {
  await source.close();
  await target.close();
}
