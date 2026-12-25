import { api } from '../lib/api';
import type { NewWorkout, Workout } from './../types';

export type WorkoutWithLastCompleted = Workout & {
  last_completed: string | null;
  has_active_session: boolean;
  exercise_count: number;
  set_count: number;
};

export async function getWorkouts(): Promise<Workout[]> {
  return (await getWorkoutsWithLastCompleted()).filter((workout) => !workout.is_temporary);
}

// Includes a temporary workout while it is being done
export function getWorkoutsWithLastCompleted(): Promise<WorkoutWithLastCompleted[]> {
  return api.get('/workouts');
}

export function getWorkout(id: string): Promise<Workout> {
  return api.get(`/workouts/${id}`);
}

export function createWorkout(workout: NewWorkout): Promise<Workout> {
  return api.post('/workouts', workout);
}

export function updateWorkout(id: string, changes: Partial<NewWorkout>): Promise<Workout> {
  return api.patch(`/workouts/${id}`, changes);
}

export function deleteWorkout(id: string): Promise<void> {
  return api.delete(`/workouts/${id}`);
}
