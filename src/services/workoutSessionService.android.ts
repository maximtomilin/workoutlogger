import { changeSession, getStore } from '../offline/account.android';
import type { WorkoutSession } from './../types';

// Android version: sessions are saved on the phone and uploaded in the background

export async function startSession(
  workoutId: string,
  workoutName: string
): Promise<WorkoutSession> {
  return changeSession((store) => store.startSession(workoutId, workoutName));
}

export async function completeSession(id: string): Promise<WorkoutSession> {
  return changeSession((store) => store.completeSession(id), { pull: true });
}

export async function getSession(id: string): Promise<WorkoutSession> {
  return (await getStore()).getSession(id);
}

export async function getActiveSession(workoutId?: string): Promise<WorkoutSession | null> {
  return (await getStore()).getActiveSession(workoutId);
}

export async function getSessionHistory(workoutId?: string): Promise<WorkoutSession[]> {
  const sessions = await (await getStore()).getSessions();
  return sessions.filter((s) => s.completed_at && (!workoutId || s.workout_id === workoutId));
}

export async function getSessionsCompletedSince(since: Date): Promise<WorkoutSession[]> {
  return (await getSessionHistory()).filter((s) => (s.completed_at ?? '') >= since.toISOString());
}

export async function getLastCompletedAt(workoutId: string): Promise<string | null> {
  return (await getSessionHistory(workoutId))[0]?.completed_at ?? null;
}

export async function deleteSession(id: string): Promise<void> {
  return changeSession((store) => store.deleteSession(id), { pull: true });
}

export async function cancelActiveSession(id: string): Promise<void> {
  return changeSession((store) => store.cancelSession(id));
}
