alter table public.exercises
  add column owner_id uuid references auth.users(id) on delete cascade default auth.uid();

alter table public.workouts
  add column owner_id uuid references auth.users(id) on delete cascade default auth.uid();

alter table public.workout_sessions
  add column owner_id uuid references auth.users(id) on delete cascade default auth.uid();

alter table public.logged_sets
  add column owner_id uuid references auth.users(id) on delete cascade default auth.uid();

create index exercises_owner_id_idx on public.exercises(owner_id);
create index workouts_owner_id_idx on public.workouts(owner_id);
create index workout_sessions_owner_id_idx on public.workout_sessions(owner_id);
create index logged_sets_owner_id_idx on public.logged_sets(owner_id);

create table public.legacy_data_claim (
  id boolean primary key default true check (id),
  owner_id uuid references auth.users(id) on delete cascade,
  claimed_at timestamptz
);

insert into public.legacy_data_claim (id)
values (true)
on conflict (id) do nothing;

alter table public.legacy_data_claim enable row level security;
revoke all on public.legacy_data_claim from anon, authenticated;

create or replace function public.claim_legacy_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_claimed_by uuid;
begin
  if v_owner_id is null then
    raise exception 'Sign in before claiming existing workout data.';
  end if;

  insert into public.legacy_data_claim (id)
  values (true)
  on conflict (id) do nothing;

  select owner_id
  into v_claimed_by
  from public.legacy_data_claim
  where id = true
  for update;

  if v_claimed_by is not null then
    return;
  end if;

  update public.workouts
  set owner_id = v_owner_id
  where owner_id is null;

  update public.exercises
  set owner_id = v_owner_id
  where owner_id is null;

  update public.workout_sessions ws
  set owner_id = coalesce(w.owner_id, v_owner_id)
  from public.workouts w
  where ws.workout_id = w.id
    and ws.owner_id is null;

  update public.workout_sessions
  set owner_id = v_owner_id
  where owner_id is null;

  update public.logged_sets ls
  set owner_id = ws.owner_id
  from public.workout_sessions ws
  where ls.session_id = ws.id
    and ls.owner_id is null;

  update public.logged_sets
  set owner_id = v_owner_id
  where owner_id is null;

  update public.legacy_data_claim
  set owner_id = v_owner_id,
      claimed_at = now()
  where id = true;
end;
$$;

revoke all on function public.claim_legacy_data() from public, anon;
grant execute on function public.claim_legacy_data() to authenticated;

do $$
declare
  v_policy record;
begin
  for v_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'exercises',
        'workouts',
        'workout_exercises',
        'workout_sessions',
        'logged_sets',
        'session_exercise_swaps',
        'workout_exercise_originals'
      )
  loop
    execute format(
      'drop policy %I on %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
  end loop;
end;
$$;

alter table public.exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.logged_sets enable row level security;
alter table public.session_exercise_swaps enable row level security;
alter table public.workout_exercise_originals enable row level security;

revoke all on public.exercises, public.workouts, public.workout_exercises,
  public.workout_sessions, public.logged_sets, public.session_exercise_swaps,
  public.workout_exercise_originals from anon;

grant select, insert, update, delete on public.exercises, public.workouts,
  public.workout_exercises, public.workout_sessions, public.logged_sets,
  public.session_exercise_swaps, public.workout_exercise_originals to authenticated;

create policy exercises_owner_access on public.exercises
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy workouts_owner_access on public.workouts
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy workout_exercises_owner_access on public.workout_exercises
  for all to authenticated
  using (
    exists (
      select 1
      from public.workouts w
      where w.id = workout_id
        and w.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and e.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workouts w
      where w.id = workout_id
        and w.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and e.owner_id = (select auth.uid())
    )
  );

create policy workout_sessions_owner_access on public.workout_sessions
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (
      workout_id is null
      or exists (
        select 1
        from public.workouts w
        where w.id = workout_id
          and w.owner_id = (select auth.uid())
      )
    )
  );

create policy logged_sets_owner_access on public.logged_sets
  for all to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (
      select 1
      from public.workout_sessions ws
      where ws.id = session_id
        and ws.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and e.owner_id = (select auth.uid())
    )
  )
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1
      from public.workout_sessions ws
      where ws.id = session_id
        and ws.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and e.owner_id = (select auth.uid())
    )
  );

create policy session_exercise_swaps_owner_access on public.session_exercise_swaps
  for all to authenticated
  using (
    exists (
      select 1
      from public.workout_sessions ws
      join public.workout_exercises we
        on we.id = workout_exercise_id
       and we.workout_id = ws.workout_id
      where ws.id = session_id
        and ws.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = replacement_exercise_id
        and e.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workout_sessions ws
      join public.workout_exercises we
        on we.id = workout_exercise_id
       and we.workout_id = ws.workout_id
      where ws.id = session_id
        and ws.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = replacement_exercise_id
        and e.owner_id = (select auth.uid())
    )
  );

create policy workout_exercise_originals_owner_access on public.workout_exercise_originals
  for all to authenticated
  using (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_exercise_id
        and w.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = original_exercise_id
        and e.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workout_exercises we
      join public.workouts w on w.id = we.workout_id
      where we.id = workout_exercise_id
        and w.owner_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = original_exercise_id
        and e.owner_id = (select auth.uid())
    )
  );

revoke all on function public.complete_workout_session(text) from public, anon;
revoke all on function public.cancel_active_workout_session(text) from public, anon;
grant execute on function public.complete_workout_session(text) to authenticated;
grant execute on function public.cancel_active_workout_session(text) to authenticated;
