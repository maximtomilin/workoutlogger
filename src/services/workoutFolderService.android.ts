import { api } from '../lib/api';
import { getStore, requireOnline } from '../offline/account.android';
import type { WorkoutFolder } from '../types';

// Android version: reads from the phone. Folders change on the server first, like saved plans.

export async function getWorkoutFolders(): Promise<WorkoutFolder[]> {
  return (await getStore()).getWorkoutFolders();
}

export async function createWorkoutFolder(
  name: string,
  workoutIds: string[]
): Promise<WorkoutFolder> {
  await requireOnline('create a folder');
  const data = await api.post<WorkoutFolder>('/workout-folders', { name, workout_ids: workoutIds });
  await (await getStore()).putWorkoutFolder(data, workoutIds);
  return data;
}

export async function updateWorkoutFolder(
  id: string,
  name: string,
  workoutIds: string[]
): Promise<WorkoutFolder> {
  await requireOnline('edit a folder');
  const data = await api.put<WorkoutFolder>(`/workout-folders/${id}`, {
    name,
    workout_ids: workoutIds,
  });
  await (await getStore()).putWorkoutFolder(data, workoutIds);
  return data;
}

export async function deleteWorkoutFolder(id: string): Promise<void> {
  await requireOnline('delete a folder');
  await api.delete(`/workout-folders/${id}`);
  await (await getStore()).removeWorkoutFolder(id);
}
