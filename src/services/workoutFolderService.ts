import { api } from '../lib/api';
import type { WorkoutFolder } from '../types';

export function getWorkoutFolders(): Promise<WorkoutFolder[]> {
  return api.get('/workout-folders');
}

// The folder holds exactly these workouts afterwards. One that was in another folder moves.
export function createWorkoutFolder(name: string, workoutIds: string[]): Promise<WorkoutFolder> {
  return api.post('/workout-folders', { name, workout_ids: workoutIds });
}

export function updateWorkoutFolder(
  id: string,
  name: string,
  workoutIds: string[]
): Promise<WorkoutFolder> {
  return api.put(`/workout-folders/${id}`, { name, workout_ids: workoutIds });
}

// The workouts in it are kept
export function deleteWorkoutFolder(id: string): Promise<void> {
  return api.delete(`/workout-folders/${id}`);
}
