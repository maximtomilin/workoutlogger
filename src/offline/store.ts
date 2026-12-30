import type {
  Exercise,
  LoggedSet,
  NewLoggedSet,
  NewWorkout,
  NewWorkoutExercise,
  Workout,
  WorkoutExercise,
  WorkoutExerciseWithExercise,
  WorkoutFolder,
  WorkoutSession,
} from '../types';
import { DEFAULT_TARGET_SETS } from '../types';
import { migrate, type Sql } from './sql';
import type { SessionPayload, Snapshot } from './types';

type SessionRow = WorkoutSession & { workout_name: string | null; dirty: number };
type WorkoutRow = Omit<Workout, 'is_temporary' | 'rest_timer_enabled'> & {
  is_temporary: number;
  rest_timer_enabled: number;
  local_only: number;
};

export type PendingSession = { id: string; revision: number; payload: SessionPayload };
export type HistorySession = WorkoutSession & {
  not_synced: boolean;
  workout_color: string | null;
  sets: (LoggedSet & { exercise: { name: string; muscle_target: string } | null })[];
};

const SESSION_COLUMNS = 'id, workout_id, workout_name, started_at, completed_at, dirty';
const SET_COLUMNS = 'id, session_id, exercise_id, set_number, reps, weight_kg, completed_at';

const toIso = (value: string) => new Date(value).toISOString();
const toIsoOrNull = (value: string | null) => (value === null ? null : toIso(value));

function toWorkout({ local_only: _, ...row }: WorkoutRow): Workout {
  return {
    ...row,
    is_temporary: row.is_temporary === 1,
    rest_timer_enabled: row.rest_timer_enabled === 1,
  };
}

function toSession({ dirty: _, ...row }: SessionRow): WorkoutSession {
  return row;
}

// The workout data on the phone. Sessions are written here first and sent to the server later;
// saved plans and exercises are copies of what the server has.
export class WorkoutStore {
  private queue: Promise<unknown> = Promise.resolve();
  // Goes up when a saved plan or exercise changes, so an older download can't undo the change
  planRevision = 0;

  private constructor(
    private readonly sql: Sql,
    private readonly newId: () => string,
    private readonly now: () => Date
  ) {}

  static async open(sql: Sql, newId: () => string, now = () => new Date()): Promise<WorkoutStore> {
    await migrate(sql);
    return new WorkoutStore(sql, newId, now);
  }

  // One task at a time, because everything shares a single connection: without this, a query
  // could land in the middle of someone else's transaction.
  private read<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private write<T>(task: () => Promise<T>): Promise<T> {
    return this.read(async () => {
      let result!: T;
      await this.sql.transaction(async () => {
        result = await task();
      });
      return result;
    });
  }

  private async first<T>(source: string, ...params: (string | number | null)[]) {
    return (await this.sql.all<T>(source, ...params))[0] ?? null;
  }

  // --- Exercises and plans ---

  hasDownloaded(): Promise<boolean> {
    return this.read(
      async () => (await this.first(`select 1 from meta where key = 'downloaded_at'`)) !== null
    );
  }

  getExercises(): Promise<Exercise[]> {
    return this.read(() => this.sql.all<Exercise>('select * from exercises order by name collate nocase'));
  }

  getExercise(id: string): Promise<Exercise> {
    return this.read(async () => {
      const exercise = await this.first<Exercise>('select * from exercises where id = ?', id);
      if (!exercise) throw new Error('This exercise no longer exists.');
      return exercise;
    });
  }

  getWorkouts(): Promise<Workout[]> {
    return this.read(async () => {
      const rows = await this.sql.all<WorkoutRow>('select * from workouts order by name collate nocase');
      return rows.map(toWorkout);
    });
  }

  getWorkout(id: string): Promise<Workout> {
    return this.read(async () => {
      const row = await this.first<WorkoutRow>('select * from workouts where id = ?', id);
      if (!row) throw new Error('This workout no longer exists.');
      return toWorkout(row);
    });
  }

  getWorkoutFolders(): Promise<WorkoutFolder[]> {
    return this.read(() =>
      this.sql.all<WorkoutFolder>('select * from workout_folders order by name collate nocase, id')
    );
  }

  isLocalWorkout(id: string): Promise<boolean> {
    return this.read(
      async () =>
        (await this.first('select 1 from workouts where id = ? and local_only = 1', id)) !== null
    );
  }

  getWorkoutExercises(workoutId: string): Promise<WorkoutExerciseWithExercise[]> {
    return this.read(async () => {
      const items = await this.sql.all<WorkoutExercise & { original_exercise_id: string | null }>(
        `select we.*, o.original_exercise_id
         from workout_exercises we
         left join workout_exercise_originals o on o.workout_exercise_id = we.id
         where we.workout_id = ?
         order by we.position`,
        workoutId
      );
      const exercises = new Map(
        (await this.sql.all<Exercise>('select * from exercises')).map((e) => [e.id, e])
      );
      return items.flatMap((item) => {
        const exercise = exercises.get(item.exercise_id);
        if (!exercise) return [];
        const original = item.original_exercise_id
          ? (exercises.get(item.original_exercise_id) ?? null)
          : null;
        return [{ ...item, exercise, original_exercise: original }];
      });
    });
  }

  // How many exercises and planned sets each workout has; empty workouts are left out
  getWorkoutSizes(): Promise<{ workout_id: string; exercise_count: number; set_count: number }[]> {
    return this.read(() =>
      this.sql.all(
        `select workout_id, count(*) as exercise_count,
           sum(coalesce(target_sets, ?)) as set_count
         from workout_exercises group by workout_id`,
        DEFAULT_TARGET_SETS
      )
    );
  }

  // The saved workouts each exercise is part of, oldest workout first
  getExerciseWorkouts(): Promise<{ exercise_id: string; workout_id: string; color: string | null }[]> {
    return this.read(() =>
      this.sql.all(
        `select we.exercise_id, w.id as workout_id, w.color
         from workout_exercises we join workouts w on w.id = we.workout_id
         where w.is_temporary = 0
         order by w.created_at, w.id`
      )
    );
  }

  // A temporary workout stays on this phone; only its session is sent once it is finished
  createTemporaryWorkout(workout: NewWorkout): Promise<Workout> {
    return this.write(async () => {
      const row: WorkoutRow = {
        id: this.newId(),
        name: workout.name,
        created_at: this.now().toISOString(),
        is_temporary: 1,
        rest_timer_enabled: workout.rest_timer_enabled ? 1 : 0,
        rest_timer_seconds: workout.rest_timer_seconds ?? 60,
        color: workout.color ?? null,
        local_only: 1,
      };
      await this.insertWorkouts([row]);
      return toWorkout(row);
    });
  }

  addLocalWorkoutExercise(item: NewWorkoutExercise): Promise<WorkoutExercise> {
    return this.write(async () => {
      const row: WorkoutExercise = {
        id: this.newId(),
        workout_id: item.workout_id,
        exercise_id: item.exercise_id,
        position: item.position,
        target_sets: item.target_sets ?? null,
        rep_min: item.rep_min ?? null,
        rep_max: item.rep_max ?? null,
      };
      await this.insertWorkoutExercises([row]);
      return row;
    });
  }

  // The methods below mirror a change that the server has already accepted

  putExercise(exercise: Exercise): Promise<void> {
    this.planRevision++;
    return this.write(() => this.insertExercises([exercise]));
  }

  removeExercise(id: string): Promise<void> {
    this.planRevision++;
    return this.write(async () => {
      await this.sql.run('delete from workout_exercises where exercise_id = ?', id);
      await this.sql.run('delete from exercises where id = ?', id);
    });
  }

  putWorkout(workout: Workout): Promise<void> {
    this.planRevision++;
    return this.write(() => this.insertWorkouts([workout]));
  }

  removeWorkout(id: string): Promise<void> {
    this.planRevision++;
    return this.write(async () => {
      await this.deleteWorkoutRows(id);
      await this.sql.run('update workout_sessions set workout_id = null where workout_id = ?', id);
    });
  }

  // The folder holds exactly these workouts afterwards
  putWorkoutFolder(folder: WorkoutFolder, workoutIds: string[]): Promise<void> {
    this.planRevision++;
    return this.write(async () => {
      await this.insertWorkoutFolders([folder]);
      await this.sql.run('update workouts set folder_id = null where folder_id = ?', folder.id);
      await this.sql.run(
        'update workouts set folder_id = ? where id in (select value from json_each(?))',
        folder.id,
        JSON.stringify(workoutIds)
      );
    });
  }

  removeWorkoutFolder(id: string): Promise<void> {
    this.planRevision++;
    return this.write(async () => {
      await this.sql.run('update workouts set folder_id = null where folder_id = ?', id);
      await this.sql.run('delete from workout_folders where id = ?', id);
    });
  }

  putWorkoutExercises(items: WorkoutExercise[]): Promise<void> {
    this.planRevision++;
    return this.write(() => this.insertWorkoutExercises(items));
  }

  removeWorkoutExercise(id: string): Promise<void> {
    this.planRevision++;
    return this.write(async () => {
      await this.sql.run('delete from workout_exercises where id = ?', id);
      await this.sql.run('delete from workout_exercise_originals where workout_exercise_id = ?', id);
    });
  }

  countSets(exerciseId: string): Promise<number> {
    return this.read(async () => {
      const row = await this.first<{ count: number }>(
        'select count(*) as count from logged_sets where exercise_id = ?',
        exerciseId
      );
      return row?.count ?? 0;
    });
  }

  // --- Sessions ---

  startSession(workoutId: string, workoutName: string): Promise<WorkoutSession> {
    return this.write(async () => {
      const session = {
        id: this.newId(),
        workout_id: workoutId,
        workout_name: workoutName,
        started_at: this.now().toISOString(),
        completed_at: null,
      };
      await this.sql.run(
        `insert into workout_sessions (id, workout_id, workout_name, started_at, dirty)
         values (?, ?, ?, ?, 1)`,
        session.id,
        session.workout_id,
        session.workout_name,
        session.started_at
      );
      return session;
    });
  }

  getSession(id: string): Promise<WorkoutSession> {
    return this.read(async () => toSession(await this.requireSession(id)));
  }

  getActiveSession(workoutId?: string): Promise<WorkoutSession | null> {
    return this.read(async () => {
      const row = await this.first<SessionRow>(
        `select ${SESSION_COLUMNS} from workout_sessions
         where deleted = 0 and completed_at is null and (? is null or workout_id = ?)
         order by started_at desc limit 1`,
        workoutId ?? null,
        workoutId ?? null
      );
      return row ? toSession(row) : null;
    });
  }

  // Every session that is not deleted, newest first
  getSessions(): Promise<WorkoutSession[]> {
    return this.read(async () => {
      const rows = await this.sql.all<SessionRow>(
        `select ${SESSION_COLUMNS} from workout_sessions
         where deleted = 0 order by coalesce(completed_at, started_at) desc`
      );
      return rows.map(toSession);
    });
  }

  // Completed sessions with their sets, newest first
  getHistory(limit: number, workoutId?: string): Promise<HistorySession[]> {
    return this.read(async () => {
      const sessions = await this.sql.all<SessionRow & { workout_color: string | null }>(
        `select ${SESSION_COLUMNS},
           (select w.color from workouts w where w.id = workout_id) as workout_color
         from workout_sessions
         where deleted = 0 and completed_at is not null and (? is null or workout_id = ?)
         order by completed_at desc limit ?`,
        workoutId ?? null,
        workoutId ?? null,
        limit
      );
      const sets = await this.sql.all<LoggedSet & { name: string | null; muscle: string | null }>(
        `select ${SET_COLUMNS.split(', ')
          .map((column) => `ls.${column}`)
          .join(', ')}, e.name, e.muscle_target as muscle
         from logged_sets ls left join exercises e on e.id = ls.exercise_id
         where ls.session_id in (select value from json_each(?))`,
        JSON.stringify(sessions.map((s) => s.id))
      );
      const bySession = new Map<string, HistorySession['sets']>();
      for (const { name, muscle, ...set } of sets) {
        const list = bySession.get(set.session_id) ?? [];
        list.push({ ...set, exercise: name === null ? null : { name, muscle_target: muscle ?? '' } });
        bySession.set(set.session_id, list);
      }
      return sessions.map((s) => ({
        ...toSession(s),
        workout_color: s.workout_color,
        not_synced: s.dirty > 0,
        sets: bySession.get(s.id) ?? [],
      }));
    });
  }

  completeSession(id: string): Promise<WorkoutSession> {
    return this.write(async () => {
      const session = await this.requireActiveSession(id);
      const workout = session.workout_id
        ? await this.first<WorkoutRow>('select * from workouts where id = ?', session.workout_id)
        : null;
      const temporary = workout?.is_temporary === 1;
      if (session.workout_id && !temporary) await this.applySwaps(id, session.workout_id);

      const completed: WorkoutSession = {
        id,
        workout_id: temporary ? null : session.workout_id,
        workout_name: session.workout_name ?? workout?.name ?? 'Workout',
        started_at: session.started_at,
        completed_at: this.now().toISOString(),
      };
      await this.sql.run(
        `update workout_sessions
         set completed_at = ?, workout_name = ?, workout_id = ?, dirty = dirty + 1
         where id = ?`,
        completed.completed_at,
        completed.workout_name ?? null,
        completed.workout_id,
        id
      );
      if (temporary && workout) await this.deleteWorkoutRows(workout.id);
      return completed;
    });
  }

  cancelSession(id: string): Promise<void> {
    return this.write(async () => {
      const session = await this.requireActiveSession(id);
      await this.markDeleted(id);
      const temporary = await this.first(
        'select 1 from workouts where id = ? and is_temporary = 1',
        session.workout_id
      );
      if (temporary && session.workout_id) await this.deleteWorkoutRows(session.workout_id);
    });
  }

  deleteSession(id: string): Promise<void> {
    return this.write(async () => {
      await this.requireSession(id);
      await this.markDeleted(id);
    });
  }

  // --- Sets and swaps ---

  getSets(sessionId: string): Promise<LoggedSet[]> {
    return this.read(() =>
      this.sql.all<LoggedSet>(
        `select ${SET_COLUMNS} from logged_sets where session_id = ? order by exercise_id, set_number`,
        sessionId
      )
    );
  }

  getSetsForExercise(exerciseId: string): Promise<LoggedSet[]> {
    return this.read(() =>
      this.sql.all<LoggedSet>(
        `select ${SET_COLUMNS} from logged_sets where exercise_id = ? order by completed_at`,
        exerciseId
      )
    );
  }

  getLastSets(exerciseId: string, excludeSessionId?: string): Promise<LoggedSet[]> {
    return this.read(() =>
      this.sql.all<LoggedSet>(
        `select ${SET_COLUMNS} from logged_sets
         where exercise_id = ?1 and session_id = (
           select session_id from logged_sets
           where exercise_id = ?1 and session_id <> ?2
           order by completed_at desc limit 1
         )
         order by set_number`,
        exerciseId,
        excludeSessionId ?? ''
      )
    );
  }

  logSet(set: NewLoggedSet): Promise<LoggedSet> {
    return this.write(async () => {
      await this.requireSession(set.session_id);
      const row: LoggedSet = { ...set, id: this.newId(), completed_at: this.now().toISOString() };
      await this.insertSets([row]);
      await this.touch(set.session_id);
      return row;
    });
  }

  updateSet(id: string, changes: { reps?: number; weight_kg?: number }): Promise<LoggedSet> {
    return this.write(async () => {
      const current = await this.first<LoggedSet>(
        `select ${SET_COLUMNS} from logged_sets where id = ?`,
        id
      );
      if (!current) throw new Error('This set no longer exists.');
      const updated = { ...current, ...changes };
      await this.sql.run(
        'update logged_sets set reps = ?, weight_kg = ? where id = ?',
        updated.reps,
        updated.weight_kg,
        id
      );
      await this.touch(current.session_id);
      return updated;
    });
  }

  deleteSet(id: string): Promise<void> {
    return this.write(async () => {
      const set = await this.first<LoggedSet>('select session_id from logged_sets where id = ?', id);
      if (!set) return;
      await this.sql.run('delete from logged_sets where id = ?', id);
      await this.sql.run('insert into removed_sets (id, session_id) values (?, ?)', id, set.session_id);
      await this.touch(set.session_id);
    });
  }

  getSwaps(sessionId: string) {
    return this.read(async () => {
      const swaps = await this.sql.all<{ workout_exercise_id: string; replacement_exercise_id: string }>(
        `select workout_exercise_id, replacement_exercise_id
         from session_exercise_swaps where session_id = ?`,
        sessionId
      );
      const exercises = new Map(
        (await this.sql.all<Exercise>('select * from exercises')).map((e) => [e.id, e])
      );
      return swaps.flatMap((swap) => {
        const exercise = exercises.get(swap.replacement_exercise_id);
        return exercise ? [{ ...swap, exercise }] : [];
      });
    });
  }

  stageSwap(sessionId: string, workoutExerciseId: string, replacementId: string): Promise<void> {
    return this.write(async () => {
      await this.requireActiveSession(sessionId);
      await this.sql.run(
        'insert or replace into session_exercise_swaps values (?, ?, ?)',
        sessionId,
        workoutExerciseId,
        replacementId
      );
      await this.touch(sessionId);
    });
  }

  // --- Cached values that the server calculates ---

  getCached(key: string): Promise<string | null> {
    return this.read(async () => {
      const row = await this.first<{ value: string }>('select value from meta where key = ?', key);
      return row?.value ?? null;
    });
  }

  setCached(key: string, value: string): Promise<void> {
    return this.write(async () => {
      await this.sql.run('insert or replace into meta values (?, ?)', key, value);
    });
  }

  // --- Sync ---

  // Counts sessions the server doesn't have yet. Unfinished ones are left out of `finished`.
  countPending(): Promise<{ total: number; finished: number; error: string | null }> {
    return this.read(async () => {
      const row = await this.first<{ total: number; finished: number; error: string | null }>(
        `select count(*) as total,
           coalesce(sum(deleted = 0 and completed_at is not null), 0) as finished,
           max(sync_error) as error
         from workout_sessions where dirty > 0`
      );
      return row ?? { total: 0, finished: 0, error: null };
    });
  }

  // An unfinished temporary workout waits, because the server doesn't know its plan
  getPendingSessions(): Promise<PendingSession[]> {
    return this.read(async () => {
      const sessions = await this.sql.all<SessionRow & { deleted: number }>(
        `select ${SESSION_COLUMNS}, deleted from workout_sessions ws
         where dirty > 0 and not (
           deleted = 0 and completed_at is null and exists (
             select 1 from workouts w where w.id = ws.workout_id and w.local_only = 1
           )
         )
         order by started_at`
      );
      const pending: PendingSession[] = [];
      for (const s of sessions) {
        const sets = await this.sql.all<LoggedSet>(
          `select ${SET_COLUMNS} from logged_sets where session_id = ?`,
          s.id
        );
        const removed = await this.sql.all<{ id: string }>(
          'select id from removed_sets where session_id = ?',
          s.id
        );
        const swaps = await this.sql.all<SessionPayload['swaps'][number]>(
          `select workout_exercise_id, replacement_exercise_id
           from session_exercise_swaps where session_id = ?`,
          s.id
        );
        const exercises = await this.sql.all<SessionPayload['exercises'][number]>(
          `select id, name, muscle_target from exercises
           where id in (select exercise_id from logged_sets where session_id = ?)`,
          s.id
        );
        pending.push({
          id: s.id,
          revision: s.dirty,
          payload: {
            id: s.id,
            deleted: s.deleted === 1,
            workout_id: s.workout_id,
            workout_name: s.workout_name,
            started_at: s.started_at,
            completed_at: s.completed_at,
            sets: sets.map(({ session_id: _, ...set }) => set),
            removed_set_ids: removed.map((r) => r.id),
            swaps,
            exercises,
          },
        });
      }
      return pending;
    });
  }

  // If the session changed while it was being sent, it stays pending and is sent again
  markPushed({ id, revision, payload }: PendingSession): Promise<void> {
    return this.write(async () => {
      await this.sql.run(
        'delete from removed_sets where id in (select value from json_each(?))',
        JSON.stringify(payload.removed_set_ids)
      );
      const { changes } = await this.sql.run(
        'update workout_sessions set dirty = 0, sync_error = null where id = ? and dirty = ?',
        id,
        revision
      );
      if (changes > 0) {
        await this.sql.run('delete from workout_sessions where id = ? and deleted = 1', id);
      }
    });
  }

  markFailed(id: string, message: string): Promise<void> {
    return this.write(async () => {
      await this.sql.run('update workout_sessions set sync_error = ? where id = ?', message, id);
    });
  }

  // Replaces the copies on the phone, but never a session that still has unsent changes.
  // Returns false when a saved plan changed after the download started.
  applySnapshot(snapshot: Snapshot, planRevision: number): Promise<boolean> {
    return this.write(async () => {
      if (planRevision !== this.planRevision) return false;

      // Plans: keep local temporary workouts, and the plan of any workout in progress
      await this.sql.run(
        `delete from workouts where local_only = 0 and id not in (
           select workout_id from workout_sessions
           where dirty > 0 and deleted = 0 and completed_at is null and workout_id is not null
         )`
      );
      const incoming = JSON.stringify(snapshot.workouts.map((w) => w.id));
      await this.sql.run(
        `delete from workout_exercises
         where workout_id not in (select id from workouts)
            or workout_id in (select value from json_each(?))`,
        incoming
      );
      await this.insertWorkouts(snapshot.workouts);
      await this.sql.run('delete from workout_folders');
      await this.insertWorkoutFolders(snapshot.workout_folders ?? []);
      await this.insertWorkoutExercises(snapshot.workout_exercises);
      await this.sql.run(
        `delete from workout_exercise_originals
         where workout_exercise_id in (
             select id from workout_exercises
             where workout_id in (select value from json_each(?))
           )
            or workout_exercise_id not in (select id from workout_exercises)`,
        incoming
      );
      await this.sql.run(
        `insert or replace into workout_exercise_originals
         select value ->> 'workout_exercise_id', value ->> 'original_exercise_id' from json_each(?)`,
        JSON.stringify(snapshot.workout_exercise_originals)
      );

      // Sessions
      const synced = 'select id from workout_sessions where dirty = 0';
      await this.sql.run(`delete from logged_sets where session_id in (${synced})`);
      await this.sql.run(`delete from session_exercise_swaps where session_id in (${synced})`);
      await this.sql.run('delete from workout_sessions where dirty = 0');
      const unsent = new Set(
        (await this.sql.all<{ id: string }>('select id from workout_sessions')).map((s) => s.id)
      );
      await this.sql.run(
        `insert into workout_sessions (id, workout_id, workout_name, started_at, completed_at)
         select value ->> 'id', value ->> 'workout_id', value ->> 'workout_name',
           value ->> 'started_at', value ->> 'completed_at'
         from json_each(?)`,
        JSON.stringify(
          snapshot.workout_sessions
            .filter((s) => !unsent.has(s.id))
            .map((s) => ({
              ...s,
              started_at: toIso(s.started_at),
              completed_at: toIsoOrNull(s.completed_at),
            }))
        )
      );
      await this.insertSets(
        snapshot.logged_sets
          .filter((s) => !unsent.has(s.session_id))
          .map((s) => ({ ...s, weight_kg: Number(s.weight_kg), completed_at: toIso(s.completed_at) }))
      );
      await this.sql.run(
        `insert into session_exercise_swaps
         select value ->> 'session_id', value ->> 'workout_exercise_id',
           value ->> 'replacement_exercise_id'
         from json_each(?)`,
        JSON.stringify(snapshot.session_exercise_swaps.filter((s) => !unsent.has(s.session_id)))
      );

      // Exercises: keep the ones that something on the phone still uses
      await this.sql.run(
        `delete from exercises
         where id not in (select exercise_id from logged_sets)
           and id not in (select exercise_id from workout_exercises)
           and id not in (select original_exercise_id from workout_exercise_originals)
           and id not in (select replacement_exercise_id from session_exercise_swaps)`
      );
      await this.insertExercises(snapshot.exercises);

      await this.sql.run(
        `insert or replace into meta values ('downloaded_at', ?)`,
        this.now().toISOString()
      );
      return true;
    });
  }

  // --- Helpers, only called inside a task ---

  private async requireSession(id: string): Promise<SessionRow> {
    const session = await this.first<SessionRow>(
      `select ${SESSION_COLUMNS} from workout_sessions where id = ? and deleted = 0`,
      id
    );
    if (!session) throw new Error('This workout session no longer exists.');
    return session;
  }

  private async requireActiveSession(id: string): Promise<SessionRow> {
    const session = await this.requireSession(id);
    if (session.completed_at) throw new Error('This workout is already finished.');
    return session;
  }

  private async touch(sessionId: string): Promise<void> {
    await this.sql.run(
      'update workout_sessions set dirty = dirty + 1, sync_error = null where id = ?',
      sessionId
    );
  }

  private async markDeleted(id: string): Promise<void> {
    await this.sql.run('delete from logged_sets where session_id = ?', id);
    await this.sql.run('delete from removed_sets where session_id = ?', id);
    await this.sql.run('delete from session_exercise_swaps where session_id = ?', id);
    await this.sql.run('update workout_sessions set deleted = 1 where id = ?', id);
    await this.touch(id);
  }

  private async deleteWorkoutRows(id: string): Promise<void> {
    await this.sql.run(
      `delete from workout_exercise_originals
       where workout_exercise_id in (select id from workout_exercises where workout_id = ?)`,
      id
    );
    await this.sql.run('delete from workout_exercises where workout_id = ?', id);
    await this.sql.run('delete from workouts where id = ?', id);
  }

  // Same rules as sync_workout_session, so the plan looks right before the next download
  private async applySwaps(sessionId: string, workoutId: string): Promise<void> {
    const swaps = await this.sql.all<{ item: string; replacement: string }>(
      `select workout_exercise_id as item, replacement_exercise_id as replacement
       from session_exercise_swaps where session_id = ?`,
      sessionId
    );
    for (const { item, replacement } of swaps) {
      const current = await this.first<{ exercise_id: string; original: string | null }>(
        `select we.exercise_id, o.original_exercise_id as original
         from workout_exercises we
         left join workout_exercise_originals o on o.workout_exercise_id = we.id
         where we.id = ? and we.workout_id = ?`,
        item,
        workoutId
      );
      if (!current || current.exercise_id === replacement) continue;

      const allowed = await this.first(
        `select 1 from exercises a join exercises b on a.muscle_target = b.muscle_target
         where a.id = ?1 and b.id = ?2 and not exists (
           select 1 from workout_exercises we
           left join workout_exercise_originals o on o.workout_exercise_id = we.id
           where we.workout_id = ?3 and we.id <> ?4
             and (we.exercise_id = ?2 or o.original_exercise_id = ?2)
         )`,
        current.exercise_id,
        replacement,
        workoutId,
        item
      );
      if (!allowed) continue;

      if (current.original === null) {
        await this.sql.run(
          'insert into workout_exercise_originals values (?, ?)',
          item,
          current.exercise_id
        );
      } else if (current.original === replacement) {
        await this.sql.run('delete from workout_exercise_originals where workout_exercise_id = ?', item);
      }
      await this.sql.run('update workout_exercises set exercise_id = ? where id = ?', replacement, item);
    }
  }

  private async insertExercises(rows: Exercise[]): Promise<void> {
    await this.sql.run(
      `insert or replace into exercises (id, name, muscle_target, external_id, created_at)
       select value ->> 'id', value ->> 'name', value ->> 'muscle_target',
         value ->> 'external_id', value ->> 'created_at'
       from json_each(?)`,
      JSON.stringify(rows)
    );
  }

  private async insertWorkouts(rows: (Workout | WorkoutRow)[]): Promise<void> {
    await this.sql.run(
      `insert or replace into workouts (
         id, name, created_at, is_temporary, rest_timer_enabled, rest_timer_seconds, color,
         folder_id, local_only
       )
       select value ->> 'id', value ->> 'name', value ->> 'created_at',
         coalesce(value ->> 'is_temporary', 0), coalesce(value ->> 'rest_timer_enabled', 0),
         coalesce(value ->> 'rest_timer_seconds', 60), value ->> 'color',
         value ->> 'folder_id', coalesce(value ->> 'local_only', 0)
       from json_each(?)`,
      JSON.stringify(rows)
    );
  }

  private async insertWorkoutFolders(rows: WorkoutFolder[]): Promise<void> {
    await this.sql.run(
      `insert or replace into workout_folders (id, name, created_at)
       select value ->> 'id', value ->> 'name', value ->> 'created_at' from json_each(?)`,
      JSON.stringify(rows)
    );
  }

  private async insertWorkoutExercises(rows: WorkoutExercise[]): Promise<void> {
    await this.sql.run(
      `insert or replace into workout_exercises (
         id, workout_id, exercise_id, position, target_sets, rep_min, rep_max
       )
       select value ->> 'id', value ->> 'workout_id', value ->> 'exercise_id', value ->> 'position',
         value ->> 'target_sets', value ->> 'rep_min', value ->> 'rep_max'
       from json_each(?)`,
      JSON.stringify(rows)
    );
  }

  private async insertSets(rows: LoggedSet[]): Promise<void> {
    await this.sql.run(
      `insert into logged_sets (${SET_COLUMNS})
       select value ->> 'id', value ->> 'session_id', value ->> 'exercise_id',
         value ->> 'set_number', value ->> 'reps', value ->> 'weight_kg', value ->> 'completed_at'
       from json_each(?)`,
      JSON.stringify(rows)
    );
  }
}
