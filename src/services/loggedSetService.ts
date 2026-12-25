import { api } from '../lib/api';
import type { LoggedSet, NewLoggedSet } from './../types';

export function getSetsForSession(sessionId: string): Promise<LoggedSet[]> {
  return api.get(`/sessions/${sessionId}/sets`);
}

export function logSet({ session_id, ...set }: NewLoggedSet): Promise<LoggedSet> {
  return api.post(`/sessions/${session_id}/sets`, set);
}

export function updateSet(
  id: string,
  changes: Partial<Pick<LoggedSet, 'reps' | 'weight_kg'>>
): Promise<LoggedSet> {
  return api.patch(`/sets/${id}`, changes);
}

export function deleteSet(id: string): Promise<void> {
  return api.delete(`/sets/${id}`);
}

// "Last time" sets for an exercise, handy to prefill the logging screen.
// Pass the current session id to exclude it.
export function getLastSetsForExercise(
  exerciseId: string,
  excludeSessionId?: string
): Promise<LoggedSet[]> {
  return api.get(`/exercises/${exerciseId}/last-sets`, { exclude_session_id: excludeSessionId });
}
