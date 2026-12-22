import { supabase } from '../lib/supabase';
import { changeSession, getStore, requireOnline } from '../offline/account.android';
import type {
  Exercise,
  NewWorkoutExercise,
  WorkoutExercise,
  WorkoutExerciseWithExercise,
} from '@/types';

// Android version: reads from the phone. Saved plans change in Supabase first; swaps during a
// workout are saved on the phone.

export async function getWorkoutExercises(
  workoutId: string
): Promise<WorkoutExerciseWithExercise[]> {
  return (await getStore()).getWorkoutExercises(workoutId);
}

export type ExerciseWorkout = { exercise_id: string; workout_id: string; color: string | null };

export async function getExerciseWorkouts(): Promise<ExerciseWorkout[]> {
  return (await getStore()).getExerciseWorkouts();
}

export type SessionExerciseSwap = {
  workout_exercise_id: string;
  replacement_exercise_id: string;
  exercise: Exercise;
};

export async function getSessionExerciseSwaps(
  sessionId: string
): Promise<SessionExerciseSwap[]> {
  return (await getStore()).getSwaps(sessionId);
}

export async function stageSessionExerciseSwap(
  sessionId: string,
  workoutExerciseId: string,
  replacementExerciseId: string
): Promise<void> {
  return changeSession((store) =>
    store.stageSwap(sessionId, workoutExerciseId, replacementExerciseId)
  );
}

export async function addExerciseToWorkout(item: NewWorkoutExercise): Promise<WorkoutExercise> {
  const store = await getStore();
  if (await store.isLocalWorkout(item.workout_id)) return store.addLocalWorkoutExercise(item);

  await requireOnline('edit a workout');
  const { data, error } = await supabase.from('workout_exercises').insert(item).select().single();
  if (error) throw error;
  await store.putWorkoutExercises([data]);
  return data;
}

export async function updateWorkoutExercise(
  id: string,
  changes: Partial<Pick<WorkoutExercise, 'target_sets' | 'position' | 'rep_min' | 'rep_max'>>
): Promise<WorkoutExercise> {
  await requireOnline('edit a workout');
  const { data, error } = await supabase
    .from('workout_exercises')
    .update(changes)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  await (await getStore()).putWorkoutExercises([data]);
  return data;
}

export async function updateWorkoutExerciseRepRanges(
  workoutId: string,
  enabled: boolean
): Promise<WorkoutExercise[]> {
  await requireOnline('edit a workout');
  const { data, error } = await supabase
    .from('workout_exercises')
    .update({ rep_min: enabled ? 6 : null, rep_max: enabled ? 10 : null })
    .eq('workout_id', workoutId)
    .select();
  if (error) throw error;
  await (await getStore()).putWorkoutExercises(data);
  return data;
}

export async function removeExerciseFromWorkout(id: string): Promise<void> {
  await requireOnline('edit a workout');
  const { error } = await supabase.from('workout_exercises').delete().eq('id', id);
  if (error) throw error;
  await (await getStore()).removeWorkoutExercise(id);
}
