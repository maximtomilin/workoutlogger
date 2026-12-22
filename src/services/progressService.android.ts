import { getStore } from '../offline/account.android';
import { toProgressPoints, type ProgressPoint } from './progressPoints';

export type { ProgressPoint } from './progressPoints';

// Android version: includes sets that are not uploaded yet
export async function getExerciseProgress(exerciseId: string): Promise<ProgressPoint[]> {
  return toProgressPoints(await (await getStore()).getSetsForExercise(exerciseId));
}
