import { supabase } from '../lib/supabase';
import { toProgressPoints, type ProgressPoint, type ProgressRow } from './progressPoints';

export type { ProgressPoint } from './progressPoints';

// Heaviest weight lifted per session for one exercise, oldest first
export async function getExerciseProgress(exerciseId: string): Promise<ProgressPoint[]> {
  const { data, error } = await supabase
    .from('logged_sets')
    .select('session_id, weight_kg, reps, completed_at')
    .eq('exercise_id', exerciseId)
    .order('completed_at', { ascending: true });
  if (error) throw error;

  return toProgressPoints(data as ProgressRow[]);
}
