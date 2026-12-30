import { getStore } from '../offline/account.android';
import type { HistorySession } from '../offline/store';
import { buildExport, MAX_EXPORTS, type WorkoutExport } from './exportFormat';

export { formatAsText, type WorkoutExport } from './exportFormat';

// Android version: includes workouts that are not uploaded yet

function toExport(session: HistorySession): WorkoutExport {
  const result = buildExport({
    id: session.id,
    started_at: session.started_at,
    completed_at: session.completed_at ?? session.started_at,
    workout_id: session.workout_id,
    workout_name: session.workout_name ?? null,
    workout: { name: 'Workout', color: session.workout_color },
    logged_sets: session.sets,
  });
  return { ...result, notSynced: session.not_synced };
}

export async function getLatestWorkoutExport(workoutId?: string): Promise<WorkoutExport | null> {
  const [latest] = await (await getStore()).getHistory(1, workoutId);
  return latest ? toExport(latest) : null;
}

export async function getWorkoutExports(limit = MAX_EXPORTS): Promise<WorkoutExport[]> {
  return (await (await getStore()).getHistory(limit)).map(toExport);
}
