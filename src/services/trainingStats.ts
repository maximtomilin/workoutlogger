import { MUSCLES } from '../types/muscles';
import { startOfWeek } from '../types/week';
import type { ExportedExercise, ExportedSet, WorkoutExport } from './exportFormat';
import { estimateOneRepMax } from './progressPoints';

export type Amount = { value: number; unit: 'kg' | 'reps' };
export type NewRecord = { exerciseId: string; name: string; best: Amount; gain: number };
export type HistoryEntry = WorkoutExport & {
  records: NewRecord[];
  // Per exercise: the difference with the time before, or null the first time
  changes: Map<string, Amount | null>;
};

const round = (n: number) => Math.round(n * 100) / 100;

// The heaviest set; at the same weight, the one with the most reps
function bestSet(sets: ExportedSet[]): ExportedSet {
  return sets.reduce((best, s) =>
    s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.reps > best.reps) ? s : best
  );
}

export function formatAmount({ value, unit }: Amount): string {
  return `${value} ${unit === 'reps' && value === 1 ? 'rep' : unit}`;
}

export function formatChange({ value, unit }: Amount): string {
  if (value === 0) return 'Same';
  return `${value > 0 ? '+' : '−'}${formatAmount({ value: Math.abs(value), unit })}`;
}

// Adds what was new in each workout. Takes and returns the whole history, newest first.
// A record is a heavier weight than ever, or more reps for an exercise that never had weight.
export function toHistory(sessions: WorkoutExport[]): HistoryEntry[] {
  const before = new Map<string, { last: ExportedSet; maxKg: number; maxReps: number }>();
  const entries = [...sessions].reverse().map((session) => {
    const records: NewRecord[] = [];
    const changes: HistoryEntry['changes'] = new Map();
    for (const { id, name, sets } of session.exercises) {
      const best = bestSet(sets);
      const prev = before.get(id);
      if (!prev) {
        changes.set(id, null);
      } else {
        const byWeight = best.weightKg !== prev.last.weightKg;
        changes.set(id, {
          value: byWeight ? round(best.weightKg - prev.last.weightKg) : best.reps - prev.last.reps,
          unit: byWeight ? 'kg' : 'reps',
        });
        if (best.weightKg > prev.maxKg) {
          records.push({
            exerciseId: id,
            name,
            best: { value: best.weightKg, unit: 'kg' },
            gain: round(best.weightKg - prev.maxKg),
          });
        } else if (best.weightKg === 0 && prev.maxKg === 0 && best.reps > prev.maxReps) {
          records.push({
            exerciseId: id,
            name,
            best: { value: best.reps, unit: 'reps' },
            gain: best.reps - prev.maxReps,
          });
        }
      }
      before.set(id, {
        last: best,
        maxKg: Math.max(prev?.maxKg ?? 0, best.weightKg),
        maxReps: Math.max(prev?.maxReps ?? 0, best.reps),
      });
    }
    return { ...session, records, changes };
  });
  return entries.reverse();
}

export type TrainingWeek = { start: Date; days: number };

const hasSets = (session: WorkoutExport) => session.exercises.length > 0;

function sessionsBetween(sessions: WorkoutExport[], from: Date, to: Date): WorkoutExport[] {
  return sessions.filter((s) => {
    const time = new Date(s.completedAt).getTime();
    return hasSets(s) && time >= from.getTime() && time < to.getTime();
  });
}

// Days with a workout in each of the last weeks, oldest first and this week last.
// The weekly goal counts days too, so two workouts on one day are one.
export function trainingWeeks(sessions: WorkoutExport[], count: number, now = new Date()): TrainingWeek[] {
  return Array.from({ length: count }, (_, index) => {
    const start = startOfWeek(now, index - count + 1);
    const inWeek = sessionsBetween(sessions, start, startOfWeek(now, index - count + 2));
    return { start, days: new Set(inWeek.map((s) => new Date(s.completedAt).toDateString())).size };
  });
}

// How many weeks are over since the week of the first workout
export function fullWeeksSinceStart(sessions: WorkoutExport[], now = new Date()): number {
  const times = sessions.filter(hasSets).map((s) => new Date(s.completedAt).getTime());
  if (times.length === 0) return 0;
  const first = startOfWeek(new Date(Math.min(...times)));
  // Rounded, because a week with a clock change is an hour longer or shorter
  return Math.max(0, Math.round((startOfWeek(now).getTime() - first.getTime()) / (7 * 86_400_000)));
}

export type MuscleSets = { muscle: string; sets: number };

// Average sets per week over the last full weeks (at most 4), or this week's sets when there is
// no full week yet. Muscles without any set are included, to show what is missing.
export function setsPerMuscle(
  sessions: WorkoutExport[],
  now = new Date()
): { weeks: number; muscles: MuscleSets[] } {
  const weeks = Math.min(4, fullWeeksSinceStart(sessions, now));
  const period = weeks
    ? sessionsBetween(sessions, startOfWeek(now, -weeks), startOfWeek(now))
    : sessionsBetween(sessions, startOfWeek(now), startOfWeek(now, 1));
  const totals = new Map(MUSCLES.map((muscle) => [muscle, 0]));
  for (const { muscle, sets } of period.flatMap((s) => s.exercises)) {
    const name = muscle || 'Other';
    totals.set(name, (totals.get(name) ?? 0) + sets.length);
  }
  const muscles = [...totals]
    .map(([muscle, sets]) => ({ muscle, sets: Math.round((sets / Math.max(1, weeks)) * 10) / 10 }))
    .sort((a, b) => b.sets - a.sets);
  return { weeks, muscles };
}

export type ExerciseTrend = {
  exerciseId: string;
  name: string;
  latest: ExportedSet;
  latestSession: WorkoutExport;
  points: number[]; // estimated one-rep max per session, or reps without weight; oldest first
  percent: number;
};

const TREND_SESSIONS = 4;
export const TREND_WEEKS = 8;

const pointOf = (exercise: ExportedExercise, weighted: boolean) =>
  Math.max(...exercise.sets.map((s) => (weighted ? estimateOneRepMax(s.weightKg, s.reps) : s.reps)));

// Each exercise's latest session against 4 sessions before (or the first one, if there are fewer).
// Leaves out exercises done only once, or not in the last 8 weeks.
export function exerciseTrends(sessions: WorkoutExport[], now = new Date()): ExerciseTrend[] {
  const since = startOfWeek(now, -TREND_WEEKS).getTime();
  const byExercise = new Map<string, { exercise: ExportedExercise; session: WorkoutExport }[]>();
  for (const session of sessions) {
    for (const exercise of session.exercises) {
      const list = byExercise.get(exercise.id) ?? [];
      list.push({ exercise, session });
      byExercise.set(exercise.id, list);
    }
  }
  return [...byExercise].flatMap(([exerciseId, all]) => {
    const weighted = all.some(({ exercise }) => exercise.sets.some((s) => s.weightKg > 0));
    // A session where the weight was left out says nothing about strength
    const done = all.filter(({ exercise }) => pointOf(exercise, weighted) > 0);
    if (done.length < 2 || new Date(done[0].session.completedAt).getTime() < since) return [];
    const points = done.map(({ exercise }) => pointOf(exercise, weighted)).reverse();
    const current = points[points.length - 1];
    const before = points[Math.max(0, points.length - 1 - TREND_SESSIONS)];
    return {
      exerciseId,
      name: done[0].exercise.name,
      latest: bestSet(done[0].exercise.sets),
      latestSession: done[0].session,
      points,
      percent: Math.round((current / before - 1) * 100),
    };
  });
}
