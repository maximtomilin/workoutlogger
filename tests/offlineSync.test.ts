import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WorkoutStore } from '../src/offline/store';
import { pullSnapshot, pushSessions } from '../src/offline/sync';
import { OfflineError, type Remote } from '../src/offline/types';
import { migrate } from '../src/offline/sql';
import { groupWorkouts } from '../src/types/groupWorkouts';
import { getWorkoutColor, suggestWorkoutColor, WORKOUT_COLORS } from '../src/theme/workoutColors';
import { asUser, openPhoneDatabase, openServer, OTHER_USER, remoteFor } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

let pg: PGlite;
let remote: Remote;
let store: WorkoutStore;
let clock: number;
let bench: string;
let press: string;
let squat: string;
let plan: string;
let benchItem: string;

const newStore = () => WorkoutStore.open(openPhoneDatabase(), randomUUID, () => new Date(clock));
const one = async <T>(sql: string, params: unknown[] = []) => (await asUser<T>(pg, sql, params))[0];
const count = async (table: string) =>
  (await one<{ n: number }>(`select count(*)::int as n from ${table}`)).n;

async function addExercise(name: string, muscle: string) {
  const row = await one<{ id: string }>(
    'insert into exercises (name, muscle_target) values ($1, $2) returning id',
    [name, muscle]
  );
  return row.id;
}

const set = (session_id: string, exercise_id: string, set_number = 1, reps = 8, weight_kg = 60.5) => ({
  session_id, exercise_id, set_number, reps, weight_kg,
});

beforeAll(async () => {
  pg = await openServer();
  remote = remoteFor(pg);
});

beforeEach(async () => {
  await pg.exec('truncate exercises, workouts, workout_folders, workout_sessions cascade');
  clock = Date.now() - 2 * DAY;
  bench = await addExercise('Bench press', 'Chest');
  press = await addExercise('Dumbbell press', 'Chest');
  squat = await addExercise('Squat', 'Legs');
  plan = (await one<{ id: string }>(`insert into workouts (name) values ('Push') returning id`)).id;
  benchItem = (
    await one<{ id: string }>(
      `insert into workout_exercises (workout_id, exercise_id, position, target_sets)
       values ($1, $2, 0, 3) returning id`,
      [plan, bench]
    )
  ).id;
  await asUser(pg, 'insert into workout_exercises (workout_id, exercise_id, position) values ($1, $2, 1)', [plan, squat]);
  store = await newStore();
  await pullSnapshot(store, remote);
});

describe('training offline', () => {
  it('has the plan on the phone after one download', async () => {
    expect(await store.hasDownloaded()).toBe(true);
    const items = await store.getWorkoutExercises(plan);
    expect(items.map((i) => i.exercise.name)).toEqual(['Bench press', 'Squat']);
    expect((await store.getWorkout(plan)).rest_timer_enabled).toBe(false);
  });

  it('shows a finished workout in history before it is synced', async () => {
    const session = await store.startSession(plan, 'Push');
    expect((await store.getActiveSession(plan))?.id).toBe(session.id);
    await store.logSet(set(session.id, bench));
    clock += 60_000;
    await store.completeSession(session.id);

    const [entry] = await store.getHistory(10);
    expect(entry).toMatchObject({ id: session.id, not_synced: true });
    expect(entry.sets[0]).toMatchObject({ reps: 8, weight_kg: 60.5, exercise: { name: 'Bench press' } });
    expect(await store.getActiveSession(plan)).toBeNull();
    expect(await store.countPending()).toMatchObject({ total: 1, finished: 1 });
  });

  it('uses the previous session for "last time", not the current one', async () => {
    const first = await store.startSession(plan, 'Push');
    await store.logSet(set(first.id, bench, 1, 5, 100));
    await store.completeSession(first.id);
    clock += DAY;
    const second = await store.startSession(plan, 'Push');
    await store.logSet(set(second.id, bench, 1, 6, 100));
    expect((await store.getLastSets(bench, second.id)).map((s) => s.reps)).toEqual([5]);
  });

  it('keeps nothing of a set when saving it fails', async () => {
    const session = await store.startSession(plan, 'Push');
    await store.logSet(set(session.id, bench));
    await expect(store.logSet(set(session.id, bench))).rejects.toThrow();
    expect(await store.getSets(session.id)).toHaveLength(1);
  });
});

describe('syncing', () => {
  async function finishedWorkout() {
    const session = await store.startSession(plan, 'Push');
    await store.logSet(set(session.id, bench));
    clock += 60_000;
    await store.completeSession(session.id);
    return session.id;
  }

  it('keeps the real dates of a workout synced two days late', async () => {
    const startedAt = clock;
    const id = await finishedWorkout();
    await pushSessions(store, remote);

    const row = await one<{ started_at: Date; completed_at: Date }>(
      'select started_at, completed_at from workout_sessions where id = $1', [id]);
    expect(row.started_at.getTime()).toBe(startedAt);
    expect(row.completed_at.getTime()).toBe(startedAt + 60_000);
    const logged = await one<{ completed_at: Date }>('select completed_at from logged_sets');
    expect(logged.completed_at.getTime()).toBe(startedAt);
    expect(await store.countPending()).toMatchObject({ total: 0 });
  });

  it('saves a workout once when the answer gets lost and it is sent again', async () => {
    const id = await finishedWorkout();
    const lossy: Remote = {
      ...remote,
      async pushSession(payload) {
        await remote.pushSession(payload);
        throw new OfflineError('connection lost');
      },
    };
    await expect(pushSessions(store, lossy)).rejects.toThrow('connection lost');
    expect((await store.countPending()).total).toBe(1);

    await pushSessions(store, remote);
    await pullSnapshot(store, remote);
    expect(await count('workout_sessions')).toBe(1);
    expect(await count('logged_sets')).toBe(1);
    expect((await store.getHistory(10)).map((s) => [s.id, s.not_synced])).toEqual([[id, false]]);
  });

  it('sends undone and edited sets of a workout that was already uploaded', async () => {
    const session = await store.startSession(plan, 'Push');
    const a = await store.logSet(set(session.id, bench, 1));
    const b = await store.logSet(set(session.id, bench, 2));
    await pushSessions(store, remote);
    expect(await count('logged_sets')).toBe(2);

    await store.deleteSet(a.id);
    await store.logSet(set(session.id, bench, 1, 10, 40));
    await store.updateSet(b.id, { reps: 3 });
    await pushSessions(store, remote);
    const rows = await asUser(pg, 'select set_number, reps, weight_kg::float from logged_sets order by set_number');
    expect(rows).toEqual([
      { set_number: 1, reps: 10, weight_kg: 40 },
      { set_number: 2, reps: 3, weight_kg: 60.5 },
    ]);
  });

  it('sends a set again when it was logged while an upload was running', async () => {
    const session = await store.startSession(plan, 'Push');
    await store.logSet(set(session.id, bench, 1));
    let first = true;
    const slow: Remote = {
      ...remote,
      async pushSession(payload) {
        if (first) await store.logSet(set(session.id, bench, 2));
        first = false;
        await remote.pushSession(payload);
      },
    };
    await pushSessions(store, slow);
    expect((await store.countPending()).total).toBe(1);
    await pushSessions(store, slow);
    expect(await count('logged_sets')).toBe(2);
    expect((await store.countPending()).total).toBe(0);
  });

  it('does not lose unsent sets to a download', async () => {
    const session = await store.startSession(plan, 'Push');
    await store.logSet(set(session.id, bench, 1));
    await pushSessions(store, remote);
    await store.logSet(set(session.id, bench, 2));
    await pullSnapshot(store, remote);
    expect(await store.getSets(session.id)).toHaveLength(2);
  });

  it("keeps the phone's version of a set also logged on the web", async () => {
    const session = await store.startSession(plan, 'Push');
    await pushSessions(store, remote);
    await asUser(
      pg,
      'insert into logged_sets (session_id, exercise_id, set_number, reps) values ($1, $2, 1, 1), ($1, $2, 2, 2)',
      [session.id, bench]
    );
    await store.logSet(set(session.id, bench, 1, 9));
    await pushSessions(store, remote);
    const rows = await asUser(pg, 'select set_number, reps from logged_sets order by set_number');
    expect(rows).toEqual([{ set_number: 1, reps: 9 }, { set_number: 2, reps: 2 }]);
  });

  it('saves the workout when its plan was deleted on the web', async () => {
    const id = await finishedWorkout();
    await asUser(pg, 'delete from workouts');
    await pushSessions(store, remote);
    expect(
      await one('select workout_id, workout_name from workout_sessions where id = $1', [id])
    ).toEqual({ workout_id: null, workout_name: 'Push' });
  });

  it('brings back an exercise that was deleted on the web', async () => {
    await finishedWorkout();
    await asUser(pg, 'delete from workout_exercises');
    await asUser(pg, 'delete from exercises where id = $1', [bench]);
    await pushSessions(store, remote);
    expect(await one('select name from exercises where id = $1', [bench])).toEqual({ name: 'Bench press' });
    expect(await count('logged_sets')).toBe(1);
  });

  it('keeps a refused workout on the phone and still sends the others', async () => {
    const refused = await finishedWorkout();
    clock += DAY;
    await finishedWorkout();
    const picky: Remote = {
      ...remote,
      async pushSession(payload) {
        if (payload.id === refused) throw new Error('refused');
        await remote.pushSession(payload);
      },
    };
    await pushSessions(store, picky);
    expect(await store.countPending()).toEqual({ total: 1, finished: 1, error: 'refused' });
    expect(await count('workout_sessions')).toBe(1);
  });

  it('removes cancelled and deleted sessions from the server', async () => {
    const id = await finishedWorkout();
    const active = await store.startSession(plan, 'Push');
    await pushSessions(store, remote);
    expect(await count('workout_sessions')).toBe(2);
    await store.deleteSession(id);
    await store.cancelSession(active.id);
    await pullSnapshot(store, remote);
    expect(await store.getSessions()).toEqual([]);
    await pushSessions(store, remote);
    expect(await count('workout_sessions')).toBe(0);
    expect(await count('workouts')).toBe(1);
  });

  it("refuses to touch another user's workout", async () => {
    const id = await finishedWorkout();
    const [pending] = await store.getPendingSessions();
    await pushSessions(store, remote);
    const intruder = remoteFor(pg, OTHER_USER);
    await expect(
      intruder.pushSession({ ...pending.payload, sets: [], exercises: [], workout_name: 'Mine now' })
    ).resolves.not.toThrow(); // it only sees its own rows, so nothing happens
    await intruder.pushSession({ ...pending.payload, deleted: true });
    expect(await one('select workout_name from workout_sessions where id = $1', [id])).toEqual({ workout_name: 'Push' });
    await expect(intruder.pushSession(pending.payload)).rejects.toThrow();
  });

  it('ignores a download that started before a plan was changed', async () => {
    const old = await remote.fetchSnapshot();
    const revision = store.planRevision;
    await store.putWorkout({ ...(await store.getWorkout(plan)), name: 'Renamed' });
    expect(await store.applySnapshot(old, revision)).toBe(false);
    expect((await store.getWorkout(plan)).name).toBe('Renamed');
  });
});

it('trains in the new order after the exercises were moved', async () => {
  const [first, second] = await store.getWorkoutExercises(plan);
  await store.putWorkoutExercises([{ ...second, position: 0 }, { ...first, position: 1 }]);
  const items = await store.getWorkoutExercises(plan);
  expect(items.map((i) => i.exercise.name)).toEqual(['Squat', 'Bench press']);
});

describe('swaps', () => {
  const items = () =>
    asUser(pg, 'select exercise_id from workout_exercises order by position');
  const phoneItems = async (s = store) =>
    (await s.getWorkoutExercises(plan)).map((i) => ({ exercise_id: i.exercise_id }));

  async function finishWithSwap(replacement: string) {
    const session = await store.startSession(plan, 'Push');
    await store.stageSwap(session.id, benchItem, replacement);
    await store.logSet(set(session.id, replacement));
    await store.completeSession(session.id);
  }

  it('changes the plan the same way on the phone and on the server, and back', async () => {
    await finishWithSwap(press);
    await pushSessions(store, remote);
    expect(await items()).toEqual([{ exercise_id: press }, { exercise_id: squat }]);
    expect(await phoneItems()).toEqual(await items());
    expect(await count('workout_exercise_originals')).toBe(1);

    await pullSnapshot(store, remote);
    expect((await store.getWorkoutExercises(plan))[0].original_exercise?.name).toBe('Bench press');
    await finishWithSwap(bench);
    await pushSessions(store, remote);
    expect(await items()).toEqual([{ exercise_id: bench }, { exercise_id: squat }]);
    expect(await phoneItems()).toEqual(await items());
    expect(await count('workout_exercise_originals')).toBe(0);
  });

  it('is there when the unfinished workout is opened on another device', async () => {
    const session = await store.startSession(plan, 'Push');
    await store.stageSwap(session.id, benchItem, press);
    await pushSessions(store, remote);
    const other = await newStore();
    await pullSnapshot(other, remote);
    expect((await other.getActiveSession(plan))?.id).toBe(session.id);
    expect((await other.getSwaps(session.id))[0].exercise.name).toBe('Dumbbell press');
  });

  it('skips a swap that no longer fits, but saves the workout', async () => {
    await finishWithSwap(press);
    await asUser(pg, 'update workout_exercises set exercise_id = $1 where position = 1', [press]);
    await pushSessions(store, remote);
    expect(await items()).toEqual([{ exercise_id: bench }, { exercise_id: press }]);
    expect(await count('logged_sets')).toBe(1);
    expect((await store.countPending()).total).toBe(0);
  });
});

describe('temporary workouts', () => {
  async function startTemporary() {
    const workout = await store.createTemporaryWorkout({ name: 'Hotel gym', is_temporary: true });
    await store.addLocalWorkoutExercise({ workout_id: workout.id, exercise_id: squat, position: 0 });
    const session = await store.startSession(workout.id, workout.name);
    await store.logSet(set(session.id, squat));
    return { workout, session };
  }

  it('stays on the phone until it is finished, then only its history is saved', async () => {
    const { workout, session } = await startTemporary();
    await pushSessions(store, remote);
    await pullSnapshot(store, remote);
    expect(await count('workout_sessions')).toBe(0);
    expect(await store.getWorkoutExercises(workout.id)).toHaveLength(1);

    await store.completeSession(session.id);
    await pushSessions(store, remote);
    await pullSnapshot(store, remote);
    expect(await store.getWorkouts()).toHaveLength(1);
    expect(await one('select workout_id, workout_name from workout_sessions')).toEqual({
      workout_id: null, workout_name: 'Hotel gym',
    });
    expect(await count('workouts')).toBe(1);
  });

  it('removes a temporary workout started on the web when the phone finishes it', async () => {
    const { id } = await one<{ id: string }>(
      `insert into workouts (name, is_temporary) values ('Web', true) returning id`);
    await asUser(pg, 'insert into workout_sessions (workout_id) values ($1)', [id]);
    await pullSnapshot(store, remote);
    const active = await store.getActiveSession(id);
    await store.completeSession(active!.id);
    await pushSessions(store, remote);
    expect(await count('workouts')).toBe(1);
    expect(await one('select workout_id, workout_name from workout_sessions')).toEqual({
      workout_id: null, workout_name: 'Web',
    });
  });
});

describe('existing database functions', () => {
  it('still finish a workout for the web app', async () => {
    const { id } = await one<{ id: string }>(
      'insert into workout_sessions (workout_id) values ($1) returning id', [plan]);
    await asUser(pg, 'select complete_workout_session($1)', [id]);
    expect(await one('select completed_at is not null as done from workout_sessions')).toEqual({ done: true });
  });
});

describe('workout colors', () => {
  it('reach the phone, its exercises and its history', async () => {
    await asUser(pg, `update workouts set color = 'teal' where id = $1`, [plan]);
    await pullSnapshot(store, remote);
    expect((await store.getWorkout(plan)).color).toBe('teal');
    expect(await store.getExerciseWorkouts()).toEqual(
      expect.arrayContaining([{ exercise_id: bench, workout_id: plan, color: 'teal' }])
    );

    const sizes = await store.getWorkoutSizes();
    expect(sizes.find((s) => s.workout_id === plan)?.exercise_count).toBeGreaterThan(0);

    const session = await store.startSession(plan, 'Push');
    await store.logSet(set(session.id, bench));
    await store.completeSession(session.id);
    expect((await store.getHistory(1))[0].workout_color).toBe('teal');
  });

  it('are kept for a temporary workout that only exists on the phone', async () => {
    const workout = await store.createTemporaryWorkout({ name: 'Hotel gym', is_temporary: true, color: 'pink' });
    expect((await store.getWorkout(workout.id)).color).toBe('pink');
  });

  it('match the names the database accepts', async () => {
    for (const { name } of WORKOUT_COLORS) {
      await asUser(pg, 'update workouts set color = $1 where id = $2', [name, plan]);
    }
    for (const wrong of ['beige', '#FFE100', '#ffe1', '#ffe100\n', 'x#ffe100']) {
      await expect(asUser(pg, 'update workouts set color = $1', [wrong])).rejects.toThrow();
    }
  });

  it('can be any color, also on the phone', async () => {
    await asUser(pg, `update workouts set color = '#ffe100' where id = $1`, [plan]);
    await pullSnapshot(store, remote);
    expect((await store.getWorkout(plan)).color).toBe('#ffe100');
  });

  it('are different for the first workouts and stay the same without a pick', () => {
    const first = suggestWorkoutColor([]);
    const second = suggestWorkoutColor([first]);
    expect(second).not.toBe(first);
    expect(getWorkoutColor(null, plan)).toBe(getWorkoutColor(undefined, plan));
  });
});

describe('folders', () => {
  const folderOf = async (id: string) => (await store.getWorkout(id)).folder_id;

  it('reach the phone and follow changes made elsewhere', async () => {
    const { id } = await one<{ id: string }>(
      `insert into workout_folders (name) values ('Push pull legs') returning id`);
    await asUser(pg, 'update workouts set folder_id = $1', [id]);
    await pullSnapshot(store, remote);
    expect(await store.getWorkoutFolders()).toMatchObject([{ id, name: 'Push pull legs' }]);
    expect(await folderOf(plan)).toBe(id);

    // Deleted on the web: the workout stays
    await asUser(pg, 'delete from workout_folders');
    await pullSnapshot(store, remote);
    expect(await store.getWorkoutFolders()).toEqual([]);
    expect(await folderOf(plan)).toBeNull();
  });

  it('are changed on the phone the same way as on the server', async () => {
    const created_at = new Date(clock).toISOString();
    await store.putWorkoutFolder({ id: 'a', name: 'A', created_at }, [plan]);
    expect(await folderOf(plan)).toBe('a');
    await store.putWorkoutFolder({ id: 'b', name: 'B', created_at }, [plan]);
    expect(await folderOf(plan)).toBe('b');
    await store.putWorkoutFolder({ id: 'b', name: 'B2', created_at }, []);
    expect(await folderOf(plan)).toBeNull();
    await store.putWorkoutFolder({ id: 'b', name: 'B2', created_at }, [plan]);
    await store.removeWorkoutFolder('b');
    expect(await folderOf(plan)).toBeNull();
    expect(await store.getWorkoutFolders()).toMatchObject([{ name: 'A' }]);
  });

  it('are optional, for a server that does not have them yet', async () => {
    const { workout_folders: _, ...old } = await remote.fetchSnapshot();
    expect(await store.applySnapshot(old, store.planRevision)).toBe(true);
    expect(await store.getWorkoutFolders()).toEqual([]);
  });

  it('are added to a phone that already has workouts', async () => {
    const sql = openPhoneDatabase();
    await migrate(sql);
    // Back to how the previous version of the app left it
    await sql.exec(`drop table workout_folders; alter table workouts drop column folder_id;
      insert into workouts (id, name) values ('w', 'Push'); pragma user_version = 2;`);
    const updated = await WorkoutStore.open(sql, randomUUID);
    expect(await updated.getWorkouts()).toMatchObject([{ name: 'Push', folder_id: null }]);
  });

  it('show a workout outside its folder when the folder is gone', () => {
    const folder = { id: 'f', name: 'F', created_at: '' };
    const workout = (id: string, folder_id: string | null) => ({ id, name: id, created_at: '', folder_id });
    const [inside, gone, none] = [workout('1', 'f'), workout('2', 'deleted'), workout('3', null)];
    expect(groupWorkouts([inside, gone, none], [folder])).toEqual({
      groups: [{ folder, workouts: [inside] }],
      loose: [gone, none],
    });
  });
});
