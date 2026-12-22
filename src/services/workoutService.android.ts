import { supabase } from '../lib/supabase';
import { getStore, requireOnline } from '../offline/account.android';
import type { NewWorkout, Workout } from './../types';

// Android version: reads from the phone. Saved plans change in Supabase first; a temporary
// workout only ever lives on the phone, so it can be started offline.

export type WorkoutWithLastCompleted = Workout & {
  last_completed: string | null;
  has_active_session: boolean;
  exercise_count: number;
  set_count: number;
};

export async function getWorkouts(): Promise<Workout[]> {
  return (await (await getStore()).getWorkouts()).filter((w) => !w.is_temporary);
}

export async function getWorkoutsWithLastCompleted(): Promise<WorkoutWithLastCompleted[]> {
  const store = await getStore();
  const [workouts, sessions, sizes] = await Promise.all([
    store.getWorkouts(),
    store.getSessions(),
    store.getWorkoutSizes(),
  ]);
  return workouts
    .map((workout) => {
      const size = sizes.find((s) => s.workout_id === workout.id);
      const own = sessions.filter((s) => s.workout_id === workout.id);
      return {
        ...workout,
        exercise_count: size?.exercise_count ?? 0,
        set_count: size?.set_count ?? 0,
        // Sessions are sorted newest first
        last_completed: own.find((s) => s.completed_at)?.completed_at ?? null,
        has_active_session: own.some((s) => !s.completed_at),
      };
    })
    .filter((workout) => !workout.is_temporary || workout.has_active_session);
}

export async function getWorkout(id: string): Promise<Workout> {
  return (await getStore()).getWorkout(id);
}

export async function createWorkout(workout: NewWorkout): Promise<Workout> {
  if (workout.is_temporary) return (await getStore()).createTemporaryWorkout(workout);

  await requireOnline('save a new workout. A temporary workout works offline');
  const { data, error } = await supabase.from('workouts').insert(workout).select().single();
  if (error) throw error;
  await (await getStore()).putWorkout(data);
  return data;
}

export async function updateWorkout(id: string, changes: Partial<NewWorkout>): Promise<Workout> {
  await requireOnline('edit a workout');
  const { data, error } = await supabase
    .from('workouts')
    .update(changes)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  await (await getStore()).putWorkout(data);
  return data;
}

export async function deleteWorkout(id: string): Promise<void> {
  const store = await getStore();
  if (!(await store.isLocalWorkout(id))) {
    await requireOnline('delete a workout');
    const { error } = await supabase.from('workouts').delete().eq('id', id);
    if (error) throw error;
  }
  await store.removeWorkout(id);
}
