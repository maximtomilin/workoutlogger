alter table public.workouts
  add column is_temporary boolean not null default false;

alter table public.workout_sessions
  add column workout_name text;

create or replace function public.complete_workout_session(p_session_id text)
returns public.workout_sessions
language plpgsql
security invoker
as $$
declare
  v_session public.workout_sessions%rowtype;
  v_swap record;
  v_current_exercise_id public.exercises.id%type;
  v_original_exercise_id public.exercises.id%type;
  v_current_muscle text;
  v_replacement_muscle text;
  v_is_temporary boolean := false;
  v_workout_name text;
  v_current_workout_name text;
  v_workout_id public.workouts.id%type;
begin
  select *
  into v_session
  from public.workout_sessions
  where id::text = p_session_id
    and completed_at is null
  for update;

  if not found then
    raise exception 'Active workout session not found.';
  end if;

  v_workout_id := v_session.workout_id;
  v_workout_name := v_session.workout_name;

  if v_workout_id is not null then
    select name, is_temporary
    into v_current_workout_name, v_is_temporary
    from public.workouts
    where id = v_workout_id;
    v_workout_name := coalesce(v_workout_name, v_current_workout_name);
  end if;
  v_is_temporary := coalesce(v_is_temporary, false);

  if not v_is_temporary then
    for v_swap in
      select workout_exercise_id, replacement_exercise_id
      from public.session_exercise_swaps
      where session_id = v_session.id
    loop
      select exercise_id
      into v_current_exercise_id
      from public.workout_exercises
      where id = v_swap.workout_exercise_id
        and workout_id = v_workout_id
      for update;

      if not found then
        raise exception 'Workout exercise not found for this session.';
      end if;

      if v_current_exercise_id = v_swap.replacement_exercise_id then
        continue;
      end if;

      select muscle_target
      into v_current_muscle
      from public.exercises
      where id = v_current_exercise_id;

      select muscle_target
      into v_replacement_muscle
      from public.exercises
      where id = v_swap.replacement_exercise_id;

      if v_current_muscle is distinct from v_replacement_muscle then
        raise exception 'Replacement exercise must target the same muscle group.';
      end if;

      if exists (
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
      ) or exists (
        select 1
        from public.session_exercise_swaps other_swap
        where other_swap.session_id = v_session.id
          and other_swap.workout_exercise_id <> v_swap.workout_exercise_id
          and other_swap.replacement_exercise_id = v_swap.replacement_exercise_id
      ) then
        raise exception 'Replacement exercise is already in this workout.';
      end if;

      v_original_exercise_id := null;
      select original_exercise_id
      into v_original_exercise_id
      from public.workout_exercise_originals
      where workout_exercise_id = v_swap.workout_exercise_id;

      if v_original_exercise_id is not null
        and v_swap.replacement_exercise_id = v_original_exercise_id then
        update public.workout_exercises
        set exercise_id = v_original_exercise_id
        where id = v_swap.workout_exercise_id;

        delete from public.workout_exercise_originals
        where workout_exercise_id = v_swap.workout_exercise_id;
      else
        if v_original_exercise_id is null then
          insert into public.workout_exercise_originals (
            workout_exercise_id,
            original_exercise_id
          )
          values (v_swap.workout_exercise_id, v_current_exercise_id);
        end if;

        update public.workout_exercises
        set exercise_id = v_swap.replacement_exercise_id
        where id = v_swap.workout_exercise_id;
      end if;
    end loop;
  end if;

  delete from public.session_exercise_swaps
  where session_id = v_session.id;

  update public.workout_sessions
  set completed_at = now(),
      workout_name = coalesce(v_workout_name, 'Workout'),
      workout_id = case when v_is_temporary then null else workout_id end
  where id = v_session.id
  returning * into v_session;

  if v_is_temporary then
    delete from public.workouts
    where id = v_workout_id;
  end if;

  return v_session;
end;
$$;

create function public.cancel_active_workout_session(p_session_id text)
returns void
language plpgsql
security invoker
as $$
declare
  v_session public.workout_sessions%rowtype;
  v_is_temporary boolean := false;
begin
  select *
  into v_session
  from public.workout_sessions
  where id::text = p_session_id
    and completed_at is null
  for update;

  if not found then
    raise exception 'Active workout session not found.';
  end if;

  if v_session.workout_id is not null then
    select is_temporary
    into v_is_temporary
    from public.workouts
    where id = v_session.workout_id;
  end if;

  delete from public.workout_sessions
  where id = v_session.id;

  if v_is_temporary then
    delete from public.workouts
    where id = v_session.workout_id;
  end if;
end;
$$;

revoke all on function public.complete_workout_session(text) from public;
revoke all on function public.cancel_active_workout_session(text) from public;
grant execute on function public.complete_workout_session(text) to anon, authenticated;
grant execute on function public.cancel_active_workout_session(text) to anon, authenticated;
