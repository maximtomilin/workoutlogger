-- The five tables the app started with, as they were before the later migrations.
-- "if not exists" makes this a no-op on a database that already has them.
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  muscle_target text not null,
  external_id text unique,
  created_at timestamptz default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now()
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  position integer not null,
  target_sets integer,
  rep_min integer check (rep_min > 0),
  rep_max integer check (rep_max > 0),
  unique (workout_id, position),
  constraint rep_range_valid check (
    (rep_min is null and rep_max is null)
    or (rep_min is not null and rep_max is not null and rep_min <= rep_max)
  )
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid references public.workouts(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.logged_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  set_number integer not null,
  reps integer not null,
  weight_kg numeric not null default 0,
  completed_at timestamptz default now(),
  unique (session_id, exercise_id, set_number)
);
