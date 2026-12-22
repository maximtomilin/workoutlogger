import { supabase } from '../lib/supabase';
import type {
  Exercise,
  NewWorkoutExercise,
  WorkoutExercise,
  WorkoutExerciseWithExercise,
} from '@/types';

// Exercises in a workout, in order, with the exercise details joined in
export async function getWorkoutExercises(
  workoutId: string
): Promise<WorkoutExerciseWithExercise[]> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .select(
      '*, exercise:exercises(*), original:workout_exercise_originals!workout_exercise_originals_workout_exercise_id_fkey(original_exercise_id, original_exercise:exercises!workout_exercise_originals_original_exercise_id_fkey(*))'
    )
    .eq('workout_id', workoutId)
    .order('position');
  if (error) throw error;
  return data.map((row: any) => ({
    ...row,
    original_exercise_id: row.original?.original_exercise_id ?? null,
    original_exercise: row.original?.original_exercise ?? null,
  })) as WorkoutExerciseWithExercise[];
}

export type ExerciseWorkout = { exercise_id: string; workout_id: string; color: string | null };

// The saved workouts each exercise is part of, oldest workout first
export async function getExerciseWorkouts(): Promise<ExerciseWorkout[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, color, workout_exercises(exercise_id)')
    .eq('is_temporary', false)
    .order('created_at')
    .order('id');
  if (error) throw error;
  return data.flatMap((workout) =>
    workout.workout_exercises.map(({ exercise_id }) => ({
      exercise_id,
      workout_id: workout.id,
      color: workout.color,
    }))
  );
}

export type SessionExerciseSwap = {
  workout_exercise_id: string;
  replacement_exercise_id: string;
  exercise: Exercise;
};

export async function getSessionExerciseSwaps(
  sessionId: string
): Promise<SessionExerciseSwap[]> {
  const { data, error } = await supabase
    .from('session_exercise_swaps')
    .select(
      'workout_exercise_id, replacement_exercise_id, exercise:exercises!session_exercise_swaps_replacement_exercise_id_fkey(*)'
    )
    .eq('session_id', sessionId);
  if (error) throw error;
  return data as unknown as SessionExerciseSwap[];
}

export async function stageSessionExerciseSwap(
  sessionId: string,
  workoutExerciseId: string,
  replacementExerciseId: string
): Promise<void> {
  const { error } = await supabase.from('session_exercise_swaps').upsert(
    {
      session_id: sessionId,
      workout_exercise_id: workoutExerciseId,
      replacement_exercise_id: replacementExerciseId,
    },
    { onConflict: 'session_id,workout_exercise_id' }
  );
  if (error) throw error;
}

export async function addExerciseToWorkout(item: NewWorkoutExercise): Promise<WorkoutExercise> {
  const { data, error } = await supabase.from('workout_exercises').insert(item).select().single();
  if (error) throw error;
  return data;
}

export async function updateWorkoutExercise(
  id: string,
  changes: Partial<Pick<WorkoutExercise, 'target_sets' | 'position' | 'rep_min' | 'rep_max'>>
): Promise<WorkoutExercise> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .update(changes)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateWorkoutExerciseRepRanges(
  workoutId: string,
  enabled: boolean
): Promise<WorkoutExercise[]> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .update({ rep_min: enabled ? 6 : null, rep_max: enabled ? 10 : null })
    .eq('workout_id', workoutId)
    .select();
  if (error) throw error;
  return data;
}

export async function removeExerciseFromWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('workout_exercises').delete().eq('id', id);
  if (error) throw error;
}