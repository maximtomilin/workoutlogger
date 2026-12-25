import { api } from '../lib/api';
import { toProgressPoints, type ProgressPoint, type ProgressRow } from './progressPoints';

export type { ProgressPoint } from './progressPoints';

// Heaviest weight lifted per session for one exercise, oldest first
export async function getExerciseProgress(exerciseId: string): Promise<ProgressPoint[]> {
  return toProgressPoints(await api.get<ProgressRow[]>(`/exercises/${exerciseId}/sets`));
}
