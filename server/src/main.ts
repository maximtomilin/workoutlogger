import { buildApp } from './app.ts';
import { openDatabase } from './db.ts';
import { migrate } from './migrate.ts';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Add it to server/.env.`);
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');

const db = openDatabase(required('DATABASE_URL'));
const applied = await migrate(db);
if (applied.length > 0) console.log(`Updated the database: ${applied.join(', ')}`);

const app = await buildApp({
  db,
  jwtSecret,
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY,
  logger: true,
});
await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 3000) });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await db.close();
  });
}
