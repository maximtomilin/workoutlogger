import { api } from '../lib/api';
import type {
  Exercise,
  NewWorkoutExercise,
  WorkoutExercise,
  WorkoutExerciseWithExercise,
} from '@/types';

// Exercises in a workout, in order, with the exercise details joined in
export function getWorkoutExercises(workoutId: string): Promise<WorkoutExerciseWithExercise[]> {
  return api.get(`/workouts/${workoutId}/exercises`);
}

export type ExerciseWorkout = { exercise_id: string; workout_id: string; color: string | null };

// The saved workouts each exercise is part of, oldest workout first
export function getExerciseWorkouts(): Promise<ExerciseWorkout[]> {
  return api.get('/workout-exercises');
}

export type SessionExerciseSwap = {
  workout_exercise_id: string;
  replacement_exercise_id: string;
  exercise: Exercise;
};

export function getSessionExerciseSwaps(sessionId: string): Promise<SessionExerciseSwap[]> {
  return api.get(`/sessions/${sessionId}/swaps`);
}

export function stageSessionExerciseSwap(
  sessionId: string,
  workoutExerciseId: string,
  replacementExerciseId: string
): Promise<void> {
  return api.put(`/sessions/${sessionId}/swaps/${workoutExerciseId}`, {
    replacement_exercise_id: replacementExerciseId,
  });
}

export function addExerciseToWorkout({
  workout_id,
  ...item
}: NewWorkoutExercise): Promise<WorkoutExercise> {
  return api.post(`/workouts/${workout_id}/exercises`, item);
}

export function updateWorkoutExercise(
  id: string,
  changes: Partial<Pick<WorkoutExercise, 'target_sets' | 'position' | 'rep_min' | 'rep_max'>>
): Promise<WorkoutExercise> {
  return api.patch(`/workout-exercises/${id}`, changes);
}

export function updateWorkoutExerciseRepRanges(
  workoutId: string,
  enabled: boolean
): Promise<WorkoutExercise[]> {
  return api.put(`/workouts/${workoutId}/rep-ranges`, { enabled });
}

// Saves a new order. ids are those of all its workout exercises, first one on top.
export function reorderWorkoutExercises(
  workoutId: string,
  ids: string[]
): Promise<WorkoutExercise[]> {
  return api.put(`/workouts/${workoutId}/exercise-order`, { ids });
}

export function removeExerciseFromWorkout(id: string): Promise<void> {
  return api.delete(`/workout-exercises/${id}`);
}
