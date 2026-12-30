import { api } from '../lib/api';
import { changeSession, getStore, requireOnline } from '../offline/account.android';
import type {
  Exercise,
  NewWorkoutExercise,
  WorkoutExercise,
  WorkoutExerciseWithExercise,
} from '@/types';

// Android version: reads from the phone. Saved plans change on the server first; swaps during a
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
  const { workout_id, ...body } = item;
  const data = await api.post<WorkoutExercise>(`/workouts/${workout_id}/exercises`, body);
  await store.putWorkoutExercises([data]);
  return data;
}

export async function updateWorkoutExercise(
  id: string,
  changes: Partial<Pick<WorkoutExercise, 'target_sets' | 'position' | 'rep_min' | 'rep_max'>>
): Promise<WorkoutExercise> {
  await requireOnline('edit a workout');
  const data = await api.patch<WorkoutExercise>(`/workout-exercises/${id}`, changes);
  await (await getStore()).putWorkoutExercises([data]);
  return data;
}

export async function updateWorkoutExerciseRepRanges(
  workoutId: string,
  enabled: boolean
): Promise<WorkoutExercise[]> {
  await requireOnline('edit a workout');
  const data = await api.put<WorkoutExercise[]>(`/workouts/${workoutId}/rep-ranges`, { enabled });
  await (await getStore()).putWorkoutExercises(data);
  return data;
}

export async function reorderWorkoutExercises(
  workoutId: string,
  ids: string[]
): Promise<WorkoutExercise[]> {
  await requireOnline('edit a workout');
  const data = await api.put<WorkoutExercise[]>(`/workouts/${workoutId}/exercise-order`, { ids });
  await (await getStore()).putWorkoutExercises(data);
  return data;
}

export async function removeExerciseFromWorkout(id: string): Promise<void> {
  await requireOnline('edit a workout');
  await api.delete(`/workout-exercises/${id}`);
  await (await getStore()).removeWorkoutExercise(id);
}
