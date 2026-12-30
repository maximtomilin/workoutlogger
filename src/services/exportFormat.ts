export type ExportedSet = { setNumber: number; reps: number; weightKg: number };
export type ExportedExercise = {
  id: string;
  name: string;
  muscle: string;
  sets: ExportedSet[];
  volume: number;
};
export type WorkoutExport = {
  id: string; // session id
  workoutId: string | null; // null when the workout was deleted or temporary
  workoutName: string;
  workoutColor: string | null;
  startedAt: string;
  completedAt: string;
  durationMin: number;
  exercises: ExportedExercise[];
  totalVolume: number;
  notSynced?: boolean; // Android only: still waiting to be sent to the server
};

type RawSet = {
  exercise_id: string;
  set_number: number;
  reps: number;
  weight_kg: number | string;
  completed_at: string;
  exercise: { name: string; muscle_target: string } | null;
};
export type RawSession = {
  id: string;
  started_at: string;
  completed_at: string;
  workout_id: string | null;
  workout_name: string | null;
  workout: { name: string; color: string | null } | null;
  logged_sets: RawSet[];
};

export const MAX_EXPORTS = 9999; // the most the server returns at once

const round = (n: number) => Math.round(n * 100) / 100;

export function buildExport(session: RawSession): WorkoutExport {
  const sorted = [...session.logged_sets].sort(
    (a, b) => a.completed_at.localeCompare(b.completed_at) || a.set_number - b.set_number
  );

  // Group by exercise, in the order you first logged them
  const byExercise = new Map<string, ExportedExercise>();
  for (const s of sorted) {
    let ex = byExercise.get(s.exercise_id);
    if (!ex) {
      ex = {
        id: s.exercise_id,
        name: s.exercise?.name ?? 'Unknown exercise',
        muscle: s.exercise?.muscle_target ?? '',
        sets: [],
        volume: 0,
      };
      byExercise.set(s.exercise_id, ex);
    }
    const weightKg = Number(s.weight_kg);
    ex.sets.push({ setNumber: s.set_number, reps: s.reps, weightKg });
    ex.volume = round(ex.volume + s.reps * weightKg);
  }
  const exercises = [...byExercise.values()];
  for (const ex of exercises) ex.sets.sort((a, b) => a.setNumber - b.setNumber);

  const durationMs = new Date(session.completed_at).getTime() - new Date(session.started_at).getTime();
  return {
    id: session.id,
    workoutId: session.workout_id,
    workoutColor: session.workout?.color ?? null,
    workoutName: session.workout_name ?? session.workout?.name ?? 'Workout',
    startedAt: session.started_at,
    completedAt: session.completed_at,
    durationMin: Math.max(1, Math.round(durationMs / 60000)),
    exercises,
    totalVolume: round(exercises.reduce((sum, e) => sum + e.volume, 0)),
  };
}

function formatSet(s: ExportedSet): string {
  return s.weightKg > 0 ? `${s.reps} x ${s.weightKg} kg` : `${s.reps} reps (bodyweight)`;
}

export function formatAsText(w: WorkoutExport): string {
  const lines: string[] = [
    w.workoutName,
    `${new Date(w.completedAt).toLocaleString()} (${w.durationMin} min)`,
    '',
  ];
  for (const ex of w.exercises) {
    lines.push(ex.muscle ? `${ex.name} (${ex.muscle})` : ex.name);
    for (const s of ex.sets) lines.push(`  Set ${s.setNumber}: ${formatSet(s)}`);
    lines.push(`  Volume: ${ex.volume} kg`, '');
  }
  lines.push(`Total volume: ${w.totalVolume} kg`);
  return lines.join('\n');
}
