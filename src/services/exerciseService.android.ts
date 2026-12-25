import { api } from '../lib/api';
import { getStore, requireOnline } from '../offline/account.android';
import type { Exercise, NewExercise } from '@/types';

// Android version: reads from the phone. Changes to saved exercises go to the server first.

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
  const data = await api.post<Exercise>('/exercises', exercise);
  await (await getStore()).putExercise(data);
  return data;
}

export async function updateExercise(id: string, changes: Partial<NewExercise>): Promise<Exercise> {
  await requireOnline('edit an exercise');
  const data = await api.patch<Exercise>(`/exercises/${id}`, changes);
  await (await getStore()).putExercise(data);
  return data;
}

// Same rule as on the web: an exercise with logged sets can't be deleted. The server only knows
// the sets it has, so the ones on this phone are counted first.
export async function deleteExercise(id: string): Promise<void> {
  await requireOnline('delete an exercise');
  const store = await getStore();
  const count = await store.countSets(id);
  if (count > 0) {
    throw new Error(
      `This exercise is in ${count} logged ${count === 1 ? 'set' : 'sets'} in your history, so it can't be deleted. Remove those workouts from History first.`
    );
  }

  await api.delete(`/exercises/${id}`);
  await store.removeExercise(id);
}
