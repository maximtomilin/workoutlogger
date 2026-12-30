import { describe, expect, it } from 'vitest';
import { buildExport, type RawSession, type WorkoutExport } from '../src/services/exportFormat';
import { toProgressPoints } from '../src/services/progressPoints';
import {
  exerciseTrends,
  formatChange,
  fullWeeksSinceStart,
  setsPerMuscle,
  toHistory,
  trainingWeeks,
} from '../src/services/trainingStats';

const NOW = new Date(2026, 11, 30, 15); // a Wednesday

let nextId = 0;

// Sets are [reps, kg]
function session(date: Date, exercises: Record<string, [number, number][]>, muscle = 'Chest'): WorkoutExport {
  const at = date.toISOString();
  const raw: RawSession = {
    id: `s${nextId++}`,
    started_at: at,
    completed_at: at,
    workout_id: 'w',
    workout_name: 'Push',
    workout: null,
    logged_sets: Object.entries(exercises).flatMap(([name, sets]) =>
      sets.map(([reps, weight_kg], i) => ({
        exercise_id: name,
        set_number: i + 1,
        reps,
        weight_kg,
        completed_at: at,
        exercise: { name, muscle_target: muscle },
      }))
    ),
  };
  return buildExport(raw);
}

const day = (month: number, date: number, hour = 12) => new Date(2026, month - 1, date, hour);

// One session a day of one exercise; returned newest first, like the services do
const daily = (name: string, sessions: [number, number][][]) =>
  sessions.map((sets, i) => session(day(12, 1 + i), { [name]: sets })).reverse();

describe('records', () => {
  const records = (sessions: [number, number][][]) =>
    toHistory(daily('a', sessions))
      .reverse()
      .map((s) => s.records.map((r) => [r.best.value, r.best.unit, r.gain]));

  it('are a heavier weight than ever, but not the first time', () => {
    expect(records([[[5, 60]], [[8, 60]], [[5, 62.5]], [[5, 60]], [[5, 62.5]], [[3, 65]]])).toEqual([
      [], [], [[62.5, 'kg', 2.5]], [], [], [[65, 'kg', 2.5]],
    ]);
  });

  it('count reps when the exercise never had weight', () => {
    expect(records([[[5, 0]], [[7, 0], [6, 0]], [[7, 0]], [[3, 10]], [[12, 0]]])).toEqual([
      [], [[7, 'reps', 2]], [], [[10, 'kg', 10]], [],
    ]);
  });
});

describe('change since last time', () => {
  const changes = (sessions: [number, number][][]) =>
    toHistory(daily('a', sessions))
      .reverse()
      .map((s) => s.changes.get('a'))
      .map((change) => change && formatChange(change));

  it('compares the best sets, by weight first', () => {
    expect(
      changes([[[8, 60]], [[9, 60], [7, 60]], [[6, 62.5]], [[6, 62.5]], [[5, 62.5]], [[8, 60.2]]])
    ).toEqual([null, '+1 rep', '+2.5 kg', 'Same', '−1 rep', '−2.3 kg']);
  });

  it('looks past workouts without the exercise', () => {
    const history = toHistory([
      session(day(12, 3), { a: [[7, 50]] }),
      session(day(12, 2), { b: [[5, 50]] }),
      session(day(12, 1), { a: [[5, 50]] }),
    ]);
    expect(history[0].changes.get('a')).toEqual({ value: 2, unit: 'reps' });
  });
});

describe('weeks', () => {
  const sessions = [
    session(day(12, 28, 0), { a: [[5, 50]] }), // Monday, just after midnight
    session(day(12, 27, 23), { a: [[5, 50]] }), // Sunday
    session(day(12, 22, 18), { a: [[5, 50]] }),
    session(day(12, 22, 8), { a: [[5, 50]] }),
    session(day(12, 21), {}), // no sets
    session(day(12, 9), { a: [[5, 50]] }),
  ];

  it('count days with a workout, from Monday to Sunday', () => {
    expect(trainingWeeks(sessions, 4, NOW).map((w) => w.days)).toEqual([1, 0, 2, 1]);
    expect(trainingWeeks(sessions, 4, NOW)[3].start).toEqual(new Date(2026, 11, 28));
  });

  it('are counted from the first workout, also across a clock change', () => {
    expect(fullWeeksSinceStart(sessions, NOW)).toBe(3);
    expect(fullWeeksSinceStart([session(day(9, 28), { a: [[5, 50]] })], NOW)).toBe(13);
    expect(fullWeeksSinceStart([], NOW)).toBe(0);
  });
});

describe('sets per muscle', () => {
  const of = (sessions: WorkoutExport[], muscle: string) => {
    const { weeks, muscles } = setsPerMuscle(sessions, NOW);
    return [weeks, muscles.find((m) => m.muscle === muscle)?.sets];
  };

  it('averages the last 4 full weeks and leaves out this week', () => {
    const sessions = [
      session(day(12, 28), { a: [[5, 50], [5, 50]] }),
      session(day(12, 23), { a: [[5, 50], [5, 50], [5, 50]] }),
      session(day(12, 1), { a: [[5, 50], [5, 50], [5, 50]] }),
      session(day(11, 24), { a: [[5, 50], [5, 50], [5, 50]] }),
    ];
    expect(of(sessions, 'Chest')).toEqual([4, 1.5]);
    expect(of(sessions, 'Core')).toEqual([4, 0]);
  });

  it('uses this week when there is nothing older', () => {
    expect(of([session(day(12, 28), { a: [[5, 50], [5, 50]] })], 'Chest')).toEqual([0, 2]);
  });
});

describe('exercise trends', () => {
  it('compare with 4 sessions before, by estimated one-rep max', () => {
    const [trend] = exerciseTrends(
      daily('a', [[[30, 10]], [[30, 50]], [[1, 50]], [[1, 50]], [[1, 50]], [[30, 60]]]),
      NOW
    );
    expect(trend).toMatchObject({ points: [20, 100, 50, 50, 50, 120], percent: 20, latest: { weightKg: 60 } });
  });

  it('use reps without weight, and skip a session where the weight was left out', () => {
    expect(exerciseTrends(daily('a', [[[5, 0]], [[6, 0]]]), NOW)[0].percent).toBe(20);
    expect(exerciseTrends(daily('a', [[[1, 50]], [[1, 55]], [[8, 0]]]), NOW)[0].points).toEqual([50, 55]);
  });

  it('leave out exercises done once or long ago', () => {
    const sessions = [
      session(day(12, 28), { once: [[5, 50]] }),
      session(day(9, 2), { old: [[5, 50]] }),
      session(day(9, 1), { old: [[5, 50]] }),
    ];
    expect(exerciseTrends(sessions, NOW)).toEqual([]);
  });
});

it('progress points keep the best weight, reps and estimate of a session', () => {
  const row = (reps: number, weight_kg: number | string) => ({
    session_id: 's', reps, weight_kg, completed_at: day(12, 1).toISOString(),
  });
  expect(toProgressPoints([row(15, 50), row(3, '60.0'), row(4, 60)])).toMatchObject([
    { maxWeightKg: 60, repsAtMax: 4, maxReps: 15, oneRepMaxKg: 75 },
  ]);
});
