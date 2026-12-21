alter table public.workouts
  add column rest_timer_enabled boolean not null default false,
  add column rest_timer_seconds integer not null default 60
    check (rest_timer_seconds between 1 and 5999);
