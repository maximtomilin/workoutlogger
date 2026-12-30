import { api } from '../lib/api';
import { buildExport, MAX_EXPORTS, type RawSession, type WorkoutExport } from './exportFormat';

export { formatAsText, type WorkoutExport } from './exportFormat';

// The most recently completed session, optionally for one workout
export async function getLatestWorkoutExport(workoutId?: string): Promise<WorkoutExport | null> {
  const [session] = await api.get<RawSession[]>('/export', { workout_id: workoutId, limit: 1 });
  return session ? buildExport(session) : null;
}

// All completed sessions, newest first
export async function getWorkoutExports(limit = MAX_EXPORTS): Promise<WorkoutExport[]> {
  return (await api.get<RawSession[]>('/export', { limit })).map(buildExport);
}
