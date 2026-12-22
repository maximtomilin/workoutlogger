import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { OfflineError, type Remote, type SessionPayload, type Snapshot } from './types';

const PAGE_SIZE = 1000;

// No answer, an expired sign-in or a server problem: worth trying again later
function toError(error: PostgrestError, status: number): Error {
  return status === 0 || status === 401 || status === 429 || status >= 500
    ? new OfflineError(error.message)
    : new Error(error.message);
}

async function fetchAll<T extends keyof Snapshot>(table: T, orderBy: string[]): Promise<Snapshot[T]> {
  const rows: unknown[] = [];
  while (true) {
    let query = supabase
      .from(table)
      .select('*', { count: 'exact' })
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    for (const column of orderBy) query = query.order(column);
    const { data, error, status, count } = await query;
    if (error) throw toError(error, status);
    rows.push(...data);
    if (data.length === 0 || rows.length >= (count ?? 0)) return rows as Snapshot[T];
  }
}

export const supabaseRemote: Remote = {
  async pushSession(payload: SessionPayload) {
    const { error, status } = await supabase.rpc('sync_workout_session', { p_session: payload });
    if (error) throw toError(error, status);
  },

  async fetchSnapshot() {
    const [
      exercises,
      workouts,
      workout_exercises,
      workout_exercise_originals,
      workout_sessions,
      logged_sets,
      session_exercise_swaps,
    ] = await Promise.all([
      fetchAll('exercises', ['id']),
      fetchAll('workouts', ['id']),
      fetchAll('workout_exercises', ['id']),
      fetchAll('workout_exercise_originals', ['workout_exercise_id']),
      fetchAll('workout_sessions', ['id']),
      fetchAll('logged_sets', ['id']),
      fetchAll('session_exercise_swaps', ['session_id', 'workout_exercise_id']),
    ]);
    return {
      exercises,
      workouts,
      workout_exercises,
      workout_exercise_originals,
      workout_sessions,
      logged_sets,
      session_exercise_swaps,
    };
  },
};
