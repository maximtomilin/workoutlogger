export type SqlValue = string | number | null;

// The few database calls the store needs. expo-sqlite provides them in the app, node:sqlite in tests.
export interface Sql {
  exec(source: string): Promise<void>;
  run(source: string, ...params: SqlValue[]): Promise<{ changes: number }>;
  all<T>(source: string, ...params: SqlValue[]): Promise<T[]>;
  transaction(task: () => Promise<void>): Promise<void>;
}

// Timestamps are ISO strings in UTC, so they sort as text.
// workout_sessions.dirty goes up with every local change and is 0 once the server has everything.
// workouts.local_only marks temporary workouts that exist on this phone only.
const MIGRATIONS = [
  `
  create table meta (key text primary key not null, value text not null);
  create table exercises (
    id text primary key not null,
    name text not null,
    muscle_target text not null,
    external_id text,
    created_at text
  );
  create table workouts (
    id text primary key not null,
    name text not null,
    created_at text,
    is_temporary integer not null default 0,
    rest_timer_enabled integer not null default 0,
    rest_timer_seconds integer not null default 60,
    local_only integer not null default 0
  );
  create table workout_exercises (
    id text primary key not null,
    workout_id text not null,
    exercise_id text not null,
    position integer not null,
    target_sets integer,
    rep_min integer,
    rep_max integer
  );
  create index workout_exercises_workout on workout_exercises (workout_id);
  create table workout_exercise_originals (
    workout_exercise_id text primary key not null,
    original_exercise_id text not null
  );
  create table workout_sessions (
    id text primary key not null,
    workout_id text,
    workout_name text,
    started_at text not null,
    completed_at text,
    deleted integer not null default 0,
    dirty integer not null default 0,
    sync_error text
  );
  create table logged_sets (
    id text primary key not null,
    session_id text not null,
    exercise_id text not null,
    set_number integer not null,
    reps integer not null,
    weight_kg real not null,
    completed_at text not null,
    unique (session_id, exercise_id, set_number)
  );
  create index logged_sets_exercise on logged_sets (exercise_id, completed_at);
  create table removed_sets (id text primary key not null, session_id text not null);
  create table session_exercise_swaps (
    session_id text not null,
    workout_exercise_id text not null,
    replacement_exercise_id text not null,
    primary key (session_id, workout_exercise_id)
  );
  `,
  `alter table workouts add column color text;`,
  `
  create table workout_folders (
    id text primary key not null,
    name text not null,
    created_at text
  );
  alter table workouts add column folder_id text;
  `,
];

export async function migrate(sql: Sql): Promise<void> {
  const [{ user_version: version }] = await sql.all<{ user_version: number }>('pragma user_version');
  for (let next = version; next < MIGRATIONS.length; next++) {
    await sql.transaction(async () => {
      await sql.exec(MIGRATIONS[next]);
      await sql.exec(`pragma user_version = ${next + 1}`);
    });
  }
}
