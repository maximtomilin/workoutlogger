import { supabase } from '../lib/supabase';
import { buildExport, type RawSession, type WorkoutExport } from './exportFormat';

export { formatAsText, type WorkoutExport } from './exportFormat';

const SESSION_SELECT =
  'id, workout_id, started_at, completed_at, workout_name, workout:workouts(name, color), logged_sets(exercise_id, set_number, reps, weight_kg, completed_at, exercise:exercises(name, muscle_target))';

// The most recently completed session, optionally for one workout
export async function getLatestWorkoutExport(workoutId?: string): Promise<WorkoutExport | null> {
  let query = supabase
    .from('workout_sessions')
    .select(SESSION_SELECT)
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(1);
  if (workoutId) query = query.eq('workout_id', workoutId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? buildExport(data as unknown as RawSession) : null;
}

// All completed sessions, newest first
export async function getWorkoutExports(limit = 100): Promise<WorkoutExport[]> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .select(SESSION_SELECT)
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data as unknown as RawSession[]).map(buildExport);
}
