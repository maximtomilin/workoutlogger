create table public.session_exercise_swaps as
select
  ws.id as session_id,
  we.id as workout_exercise_id,
  e.id as replacement_exercise_id
from public.workout_sessions ws
cross join public.workout_exercises we
cross join public.exercises e
where false;

alter table public.session_exercise_swaps
  add constraint session_exercise_swaps_pkey
  primary key (session_id, workout_exercise_id),
  add constraint session_exercise_swaps_session_id_fkey
  foreign key (session_id) references public.workout_sessions(id) on delete cascade,
  add constraint session_exercise_swaps_workout_exercise_id_fkey
  foreign key (workout_exercise_id) references public.workout_exercises(id) on delete cascade,
  add constraint session_exercise_swaps_replacement_exercise_id_fkey
  foreign key (replacement_exercise_id) references public.exercises(id);

create table public.workout_exercise_originals as
select
  we.id as workout_exercise_id,
  e.id as original_exercise_id
from public.workout_exercises we
cross join public.exercises e
where false;

alter table public.workout_exercise_originals
  add constraint workout_exercise_originals_pkey
  primary key (workout_exercise_id),
  add constraint workout_exercise_originals_workout_exercise_id_fkey
  foreign key (workout_exercise_id) references public.workout_exercises(id) on delete cascade,
  add constraint workout_exercise_originals_original_exercise_id_fkey
  foreign key (original_exercise_id) references public.exercises(id);

grant select, insert, update, delete on public.session_exercise_swaps to anon, authenticated;
grant select, insert, update, delete on public.workout_exercise_originals to anon, authenticated;

create function public.complete_workout_session(p_session_id text)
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

  for v_swap in
    select workout_exercise_id, replacement_exercise_id
    from public.session_exercise_swaps
    where session_id = v_session.id
  loop
    select exercise_id
    into v_current_exercise_id
    from public.workout_exercises
    where id = v_swap.workout_exercise_id
      and workout_id = v_session.workout_id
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
      where other_item.workout_id = v_session.workout_id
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

  delete from public.session_exercise_swaps
  where session_id = v_session.id;

  update public.workout_sessions
  set completed_at = now()
  where id = v_session.id
  returning * into v_session;

  return v_session;
end;
$$;

grant execute on function public.complete_workout_session(text) to anon, authenticated;
