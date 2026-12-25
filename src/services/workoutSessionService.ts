import { api } from '../lib/api';
import type { WorkoutSession } from './../types';

export function startSession(workoutId: string, workoutName: string): Promise<WorkoutSession> {
  return api.post('/sessions', { workout_id: workoutId, workout_name: workoutName });
}

export function completeSession(id: string): Promise<WorkoutSession> {
  return api.post(`/sessions/${id}/complete`);
}

export function getSession(id: string): Promise<WorkoutSession> {
  return api.get(`/sessions/${id}`);
}

// A session that was started but never completed, if any
export async function getActiveSession(workoutId?: string): Promise<WorkoutSession | null> {
  const query = { status: 'active', workout_id: workoutId, limit: 1 };
  return (await api.get<WorkoutSession[]>('/sessions', query))[0] ?? null;
}

export function getSessionHistory(workoutId?: string): Promise<WorkoutSession[]> {
  return api.get('/sessions', { status: 'completed', workout_id: workoutId });
}

export function getSessionsCompletedSince(since: Date): Promise<WorkoutSession[]> {
  return api.get('/sessions', { completed_since: since.toISOString() });
}

export async function getLastCompletedAt(workoutId: string): Promise<string | null> {
  const query = { status: 'completed', workout_id: workoutId, limit: 1 };
  return (await api.get<WorkoutSession[]>('/sessions', query))[0]?.completed_at ?? null;
}

export function deleteSession(id: string): Promise<void> {
  return api.delete(`/sessions/${id}`);
}

export function cancelActiveSession(id: string): Promise<void> {
  return api.post(`/sessions/${id}/cancel`);
}
