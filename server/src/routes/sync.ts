import type { AddRoute } from './userRoutes.ts';

const SNAPSHOT_TABLES = [
  'exercises',
  'workout_folders',
  'workouts',
  'workout_exercises',
  'workout_exercise_originals',
  'workout_sessions',
  'logged_sets',
  'session_exercise_swaps',
];

// For the Android app, which logs on the phone first
export function syncRoutes(route: AddRoute): void {
  // Saves one whole workout. Sending it again is harmless. Its contents are checked by the
  // database function.
  route('POST', '/sync/session', { body: { type: 'object' } }, async (tx, { body }) => {
    await tx.rows('select public.sync_workout_session($1::jsonb)', [JSON.stringify(body)]);
  });

  // Everything the phone keeps a copy of
  route('GET', '/sync/snapshot', { snapshot: true }, async (tx) => {
    const snapshot: Record<string, unknown> = {};
    for (const table of SNAPSHOT_TABLES) snapshot[table] = await tx.rows(`select * from public.${table}`);
    return snapshot;
  });
}
