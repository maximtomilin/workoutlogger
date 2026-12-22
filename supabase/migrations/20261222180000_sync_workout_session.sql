-- Saves one workout session sent by the Android app, which logs to the phone first.
-- The whole session is saved or nothing is, and sending the same session again is harmless.
-- Row level security applies, so callers can only touch their own data.
create or replace function public.sync_workout_session(p_session jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p_session ->> 'id')::uuid;
  v_completed_at timestamptz := (p_session ->> 'completed_at')::timestamptz;
  v_existing public.workout_sessions%rowtype;
  v_exists boolean;
  v_workout_id uuid;
  v_is_temporary boolean := false;
  v_swap record;
  v_current_id uuid;
  v_original_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to sync workouts.';
  end if;
  if v_id is null then
    raise exception 'The workout session has no id.';
  end if;

  select * into v_existing
  from public.workout_sessions
  where id = v_id
  for update;
  v_exists := found;

  -- The plan may have been deleted on another device in the meantime
  select w.id, w.is_temporary into v_workout_id, v_is_temporary
  from public.workouts w
  where w.id = coalesce(v_existing.workout_id, (p_session ->> 'workout_id')::uuid);
  v_is_temporary := coalesce(v_is_temporary, false);

  if coalesce((p_session ->> 'deleted')::boolean, false) then
    delete from public.workout_sessions where id = v_id;
    if v_is_temporary and v_exists and v_existing.completed_at is null then
      delete from public.workouts where id = v_workout_id;
    end if;
    return;
  end if;

  -- An exercise deleted elsewhere comes back if this session has sets for it
  insert into public.exercises (id, name, muscle_target)
  select e.id, e.name, e.muscle_target
  from jsonb_to_recordset(coalesce(p_session -> 'exercises', '[]'::jsonb))
    as e(id uuid, name text, muscle_target text)
  on conflict (id) do nothing;

  insert into public.workout_sessions (id, workout_id, workout_name, started_at)
  values (
    v_id,
    v_workout_id,
    p_session ->> 'workout_name',
    least((p_session ->> 'started_at')::timestamptz, now())
  )
  on conflict (id) do nothing;

  delete from public.logged_sets
  where session_id = v_id
    and id in (
      select value::uuid
      from jsonb_array_elements_text(coalesce(p_session -> 'removed_set_ids', '[]'::jsonb))
    );

  -- If the same set was also logged elsewhere, the phone's version is kept
  delete from public.logged_sets ls
  using jsonb_to_recordset(coalesce(p_session -> 'sets', '[]'::jsonb))
    as s(id uuid, exercise_id uuid, set_number integer)
  where ls.session_id = v_id
    and ls.exercise_id = s.exercise_id
    and ls.set_number = s.set_number
    and ls.id <> s.id;

  insert into public.logged_sets (
    id, session_id, exercise_id, set_number, reps, weight_kg, completed_at
  )
  select s.id, v_id, s.exercise_id, s.set_number, s.reps, s.weight_kg, least(s.completed_at, now())
  from jsonb_to_recordset(coalesce(p_session -> 'sets', '[]'::jsonb))
    as s(
      id uuid, exercise_id uuid, set_number integer, reps integer,
      weight_kg numeric, completed_at timestamptz
    )
  on conflict (id) do update
    set reps = excluded.reps,
        weight_kg = excluded.weight_kg;

  -- Already finished, for example by an earlier attempt whose answer got lost
  if v_exists and v_existing.completed_at is not null then
    return;
  end if;

  delete from public.session_exercise_swaps where session_id = v_id;

  if v_completed_at is null then
    insert into public.session_exercise_swaps (
      session_id, workout_exercise_id, replacement_exercise_id
    )
    select v_id, we.id, e.id
    from jsonb_to_recordset(coalesce(p_session -> 'swaps', '[]'::jsonb))
      as s(workout_exercise_id uuid, replacement_exercise_id uuid)
    join public.workout_exercises we
      on we.id = s.workout_exercise_id and we.workout_id = v_workout_id
    join public.exercises e on e.id = s.replacement_exercise_id;
    return;
  end if;

  -- Same rules as complete_workout_session, but a swap that no longer fits the plan is skipped
  -- instead of blocking the workout from being saved.
  if not v_is_temporary then
    for v_swap in
      select s.workout_exercise_id, s.replacement_exercise_id
      from jsonb_to_recordset(coalesce(p_session -> 'swaps', '[]'::jsonb))
        as s(workout_exercise_id uuid, replacement_exercise_id uuid)
    loop
      select we.exercise_id into v_current_id
      from public.workout_exercises we
      where we.id = v_swap.workout_exercise_id
        and we.workout_id = v_workout_id
      for update;

      if not found or v_current_id = v_swap.replacement_exercise_id then
        continue;
      end if;

      if not exists (
        select 1
        from public.exercises current_exercise
        join public.exercises replacement
          on replacement.muscle_target = current_exercise.muscle_target
        where current_exercise.id = v_current_id
          and replacement.id = v_swap.replacement_exercise_id
      ) or exists (
        select 1
        from public.workout_exercises other_item
        left join public.workout_exercise_originals other_original
          on other_original.workout_exercise_id = other_item.id
        where other_item.workout_id = v_workout_id
          and other_item.id <> v_swap.workout_exercise_id
          and (
            other_item.exercise_id = v_swap.replacement_exercise_id
            or other_original.original_exercise_id = v_swap.replacement_exercise_id
          )
      ) then
        continue;
      end if;

      select o.original_exercise_id into v_original_id
      from public.workout_exercise_originals o
      where o.workout_exercise_id = v_swap.workout_exercise_id;

      if not found then
        insert into public.workout_exercise_originals (workout_exercise_id, original_exercise_id)
        values (v_swap.workout_exercise_id, v_current_id);
      elsif v_original_id = v_swap.replacement_exercise_id then
        delete from public.workout_exercise_originals
        where workout_exercise_id = v_swap.workout_exercise_id;
      end if;

      update public.workout_exercises
      set exercise_id = v_swap.replacement_exercise_id
      where id = v_swap.workout_exercise_id;
    end loop;
  end if;

  update public.workout_sessions ws
  set completed_at = least(v_completed_at, now()), -- a phone clock may run ahead
      workout_name = coalesce(ws.workout_name, p_session ->> 'workout_name', 'Workout'),
      workout_id = case when v_is_temporary then null else ws.workout_id end
  where ws.id = v_id;

  if v_is_temporary then
    delete from public.workouts where id = v_workout_id;
  end if;
end;
$$;

revoke all on function public.sync_workout_session(jsonb) from public, anon;
grant execute on function public.sync_workout_session(jsonb) to authenticated;
