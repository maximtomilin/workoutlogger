import { supabase } from '../lib/supabase';
import { DEFAULT_TARGET_SETS, type NewWorkout, type Workout } from './../types';

export type WorkoutWithLastCompleted = Workout & {
  last_completed: string | null;
  has_active_session: boolean;
  exercise_count: number;
  set_count: number;
};

export async function getWorkouts(): Promise<Workout[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('*')
    .eq('is_temporary', false)
    .order('name');
  if (error) throw error;
  return data;
}

// last_completed is derived from workout_sessions, not stored on the workout
export async function getWorkoutsWithLastCompleted(): Promise<WorkoutWithLastCompleted[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('*, workout_sessions(completed_at), workout_exercises(target_sets)')
    .order('name');
  if (error) throw error;

  return data
    .filter(
      (workout: any) =>
        !workout.is_temporary ||
        workout.workout_sessions.some(
          (session: { completed_at: string | null }) => !session.completed_at
        )
    )
    .map(({ workout_sessions, workout_exercises, ...workout }: any) => {
      const dates: string[] = workout_sessions
        .map((s: { completed_at: string | null }) => s.completed_at)
        .filter(Boolean);
      return {
        ...workout,
        exercise_count: workout_exercises.length,
        set_count: workout_exercises.reduce(
          (total: number, e: { target_sets: number | null }) =>
            total + (e.target_sets ?? DEFAULT_TARGET_SETS),
          0
        ),
        last_completed: dates.sort().at(-1) ?? null,
        has_active_session: workout_sessions.some(
          (s: { completed_at: string | null }) => s.completed_at === null
        ),
      };
    });
}

export async function getWorkout(id: string): Promise<Workout> {
  const { data, error } = await supabase.from('workouts').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function createWorkout(workout: NewWorkout): Promise<Workout> {
  const { data, error } = await supabase.from('workouts').insert(workout).select().single();
  if (error) throw error;
  return data;
}

export async function updateWorkout(id: string, changes: Partial<NewWorkout>): Promise<Workout> {
  const { data, error } = await supabase
    .from('workouts')
    .update(changes)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('workouts').delete().eq('id', id);
  if (error) throw error;
}