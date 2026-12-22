import { supabase } from '../lib/supabase';
import { getStore, requireOnline } from '../offline/account.android';
import type { Exercise, NewExercise } from '@/types';

// Android version: reads from the phone. Changes to saved exercises go to Supabase first.

export async function getExercises(): Promise<Exercise[]> {
  return (await getStore()).getExercises();
}

export async function getExercise(id: string): Promise<Exercise> {
  return (await getStore()).getExercise(id);
}

export async function searchExercises(query: string): Promise<Exercise[]> {
  const text = query.toLowerCase();
  return (await getExercises()).filter((e) => e.name.toLowerCase().includes(text));
}

export async function createExercise(exercise: NewExercise): Promise<Exercise> {
  await requireOnline('create an exercise');
  const { data, error } = await supabase.from('exercises').insert(exercise).select().single();
  if (error) throw error;
  await (await getStore()).putExercise(data);
  return data;
}

export async function updateExercise(id: string, changes: Partial<NewExercise>): Promise<Exercise> {
  await requireOnline('edit an exercise');
  const { data, error } = await supabase
    .from('exercises')
    .update(changes)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  await (await getStore()).putExercise(data);
  return data;
}

// Same rule as on the web: an exercise with logged sets can't be deleted. This also counts sets
// that are only on this phone.
export async function deleteExercise(id: string): Promise<void> {
  await requireOnline('delete an exercise');
  const store = await getStore();
  const { count: savedCount, error: countError } = await supabase
    .from('logged_sets')
    .select('id', { count: 'exact', head: true })
    .eq('exercise_id', id);
  if (countError) throw countError;
  const count = Math.max(savedCount ?? 0, await store.countSets(id));
  if (count > 0) {
    throw new Error(
      `This exercise is in ${count} logged ${count === 1 ? 'set' : 'sets'} in your history, so it can't be deleted. Remove those workouts from History first.`
    );
  }

  const { error: linkError } = await supabase.from('workout_exercises').delete().eq('exercise_id', id);
  if (linkError) throw linkError;

  const { error } = await supabase.from('exercises').delete().eq('id', id);
  if (error) throw error;
  await store.removeExercise(id);
}
