export type ProgressPoint = {
  sessionId: string;
  date: string; // when the first set of that session was logged
  maxWeightKg: number;
  repsAtMax: number; // best reps at that max weight
  maxReps: number;
  oneRepMaxKg: number; // the highest estimate of any set
};

export type ProgressRow = { session_id: string; weight_kg: number | string; reps: number; completed_at: string };

// The weight you could probably lift once (Epley formula)
export function estimateOneRepMax(weightKg: number, reps: number): number {
  return Math.round((reps <= 1 ? weightKg : weightKg * (1 + reps / 30)) * 10) / 10;
}

// The best of each session. Rows must be sorted oldest first.
export function toProgressPoints(rows: ProgressRow[]): ProgressPoint[] {
  const bySession = new Map<string, ProgressPoint>();
  for (const row of rows) {
    const weight = Number(row.weight_kg);
    const oneRepMaxKg = estimateOneRepMax(weight, row.reps);
    const existing = bySession.get(row.session_id);
    if (!existing) {
      bySession.set(row.session_id, {
        sessionId: row.session_id,
        date: row.completed_at,
        maxWeightKg: weight,
        repsAtMax: row.reps,
        maxReps: row.reps,
        oneRepMaxKg,
      });
      continue;
    }
    if (
      weight > existing.maxWeightKg ||
      (weight === existing.maxWeightKg && row.reps > existing.repsAtMax)
    ) {
      existing.maxWeightKg = weight;
      existing.repsAtMax = row.reps;
    }
    existing.maxReps = Math.max(existing.maxReps, row.reps);
    existing.oneRepMaxKg = Math.max(existing.oneRepMaxKg, oneRepMaxKg);
  }
  // Map keeps insertion order, which is already oldest first
  return [...bySession.values()];
}
