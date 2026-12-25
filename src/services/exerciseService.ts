import { api } from '../lib/api';
import type { Exercise, NewExercise } from '@/types';

export function getExercises(): Promise<Exercise[]> {
  return api.get('/exercises');
}

export function getExercise(id: string): Promise<Exercise> {
  return api.get(`/exercises/${id}`);
}

export function searchExercises(query: string): Promise<Exercise[]> {
  return api.get('/exercises', { search: query });
}

export function createExercise(exercise: NewExercise): Promise<Exercise> {
  return api.post('/exercises', exercise);
}

export function updateExercise(id: string, changes: Partial<NewExercise>): Promise<Exercise> {
  return api.patch(`/exercises/${id}`, changes);
}

// Removes the exercise from any workouts and deletes it. Refuses if it has logged sets in your
// history, so past workouts are never silently changed.
export function deleteExercise(id: string): Promise<void> {
  return api.delete(`/exercises/${id}`);
}
