create table public.user_streak_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  goal_mode text not null default 'weekly_target'
    check (goal_mode in ('scheduled_days', 'weekly_target')),
  days_of_week smallint[] not null default '{}'::smallint[],
  weekly_goal smallint not null default 3 check (weekly_goal between 1 and 7),
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now(),
  constraint user_streak_days_valid check (
    cardinality(days_of_week) <= 7
    and days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    and (goal_mode <> 'scheduled_days' or cardinality(days_of_week) > 0)
  )
);

insert into public.user_streak_settings (user_id)
select id
from auth.users
on conflict (user_id) do nothing;

create index workout_sessions_streak_owner_completed_idx
  on public.workout_sessions (owner_id, completed_at)
  where completed_at is not null;

create or replace function public.create_streak_settings_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_streak_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger create_streak_settings_after_signup
  after insert on auth.users
  for each row execute function public.create_streak_settings_for_new_user();

revoke all on function public.create_streak_settings_for_new_user()
  from public, anon, authenticated;

alter table public.user_streak_settings enable row level security;
revoke all on public.user_streak_settings from anon, authenticated;

create or replace function public.calculate_user_streak(
  p_user_id uuid,
  p_timezone text,
  p_weekly_goal integer
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_week_start date;
  v_streak integer;
begin
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_timezone
  ) then
    raise exception 'Invalid time zone.';
  end if;

  v_today := (now() at time zone p_timezone)::date;
  v_week_start := date_trunc('week', v_today::timestamp)::date;

  with recursive workout_dates as (
    select distinct (ws.completed_at at time zone p_timezone)::date as workout_date
    from public.workout_sessions ws
    where ws.owner_id = p_user_id
      and ws.completed_at is not null
      and ws.completed_at <= now()
      and exists (
        select 1 from public.logged_sets ls where ls.session_id = ws.id
      )
  ),
  weekly_counts as (
    select
      date_trunc('week', wd.workout_date::timestamp)::date as week_start,
      count(*)::integer as workout_count
    from workout_dates wd
    group by 1
  ),
  prior_streak(week_start, workout_count) as (
    select wc.week_start, wc.workout_count
    from weekly_counts wc
    where wc.week_start = v_week_start - 7
      and wc.workout_count >= p_weekly_goal

    union all

    select earlier.week_start, earlier.workout_count
    from prior_streak recent
    join weekly_counts earlier on earlier.week_start = recent.week_start - 7
    where earlier.workout_count >= p_weekly_goal
  )
  select
    (
      select count(*)::integer
      from workout_dates
      where workout_date >= v_week_start and workout_date <= v_today
    ) + coalesce((select sum(workout_count) from prior_streak), 0)::integer
  into v_streak;

  return v_streak;
end;
$$;

create or replace function public.get_my_streak(p_timezone text)
returns table (
  goal_mode text,
  days_of_week smallint[],
  weekly_goal smallint,
  timezone text,
  streak_count integer,
  workouts_this_week integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_timezone text := nullif(btrim(p_timezone), '');
  v_settings public.user_streak_settings%rowtype;
  v_today date;
  v_week_start date;
begin
  if v_user_id is null then
    raise exception 'Sign in to view your streak.';
  end if;

  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    raise exception 'Select a valid time zone to view your streak.';
  end if;

  insert into public.user_streak_settings (user_id, timezone)
  values (v_user_id, v_timezone)
  on conflict (user_id) do update
    set timezone = excluded.timezone,
        updated_at = now()
    where public.user_streak_settings.timezone is distinct from excluded.timezone;

  select * into v_settings
  from public.user_streak_settings
  where user_id = v_user_id;

  v_today := (now() at time zone v_settings.timezone)::date;
  v_week_start := date_trunc('week', v_today::timestamp)::date;

  return query
  select
    v_settings.goal_mode,
    v_settings.days_of_week,
    v_settings.weekly_goal,
    v_settings.timezone,
    public.calculate_user_streak(
      v_user_id,
      v_settings.timezone,
      v_settings.weekly_goal::integer
    ),
    (
      select count(*)::integer
      from (
        select distinct (ws.completed_at at time zone v_settings.timezone)::date as workout_date
        from public.workout_sessions ws
        where ws.owner_id = v_user_id
          and ws.completed_at is not null
          and ws.completed_at <= now()
          and exists (
            select 1 from public.logged_sets ls where ls.session_id = ws.id
          )
      ) workout_dates
      where workout_date >= v_week_start and workout_date <= v_today
    );
end;
$$;

create or replace function public.save_streak_settings(
  p_goal_mode text,
  p_days_of_week smallint[],
  p_weekly_goal smallint,
  p_timezone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_timezone text := nullif(btrim(p_timezone), '');
  v_days smallint[] := '{}'::smallint[];
  v_weekly_goal smallint;
begin
  if v_user_id is null then
    raise exception 'Sign in to update your streak goal.';
  end if;

  if p_goal_mode is null or p_goal_mode not in ('scheduled_days', 'weekly_target') then
    raise exception 'Choose a valid weekly goal type.';
  end if;

  if v_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    raise exception 'Select a valid time zone to save your streak goal.';
  end if;

  if p_goal_mode = 'scheduled_days' then
    if p_days_of_week is null
      or cardinality(p_days_of_week) = 0
      or exists (
        select 1
        from unnest(p_days_of_week) as selected_day(day)
        where selected_day.day is null or selected_day.day < 1 or selected_day.day > 7
      ) then
      raise exception 'Select at least one valid day of the week.';
    end if;

    select coalesce(array_agg(days.day order by days.day), '{}'::smallint[])
    into v_days
    from (
      select distinct selected_day.day
      from unnest(p_days_of_week) as selected_day(day)
    ) days;
    v_weekly_goal := cardinality(v_days)::smallint;
  else
    if p_weekly_goal is null or p_weekly_goal < 1 or p_weekly_goal > 7 then
      raise exception 'Your weekly goal must be between 1 and 7 workouts.';
    end if;
    v_weekly_goal := p_weekly_goal;
  end if;

  insert into public.user_streak_settings (
    user_id,
    goal_mode,
    days_of_week,
    weekly_goal,
    timezone,
    updated_at
  )
  values (
    v_user_id,
    p_goal_mode,
    v_days,
    v_weekly_goal,
    v_timezone,
    now()
  )
  on conflict (user_id) do update
    set goal_mode = excluded.goal_mode,
        days_of_week = excluded.days_of_week,
        weekly_goal = excluded.weekly_goal,
        timezone = excluded.timezone,
        updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.calculate_user_streak(uuid, text, integer)
  from public, anon, authenticated;
revoke all on function public.get_my_streak(text) from public, anon;
revoke all on function public.save_streak_settings(text, smallint[], smallint, text)
  from public, anon;
grant execute on function public.get_my_streak(text) to authenticated;
grant execute on function public.save_streak_settings(text, smallint[], smallint, text)
  to authenticated;

drop function public.list_my_friends();

create function public.list_my_friends()
returns table (user_id uuid, email text, friend_code text, streak_count integer)
language sql
security definer
set search_path = ''
as $$
  select
    case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end,
    u.email::text,
    p.friend_code,
    public.calculate_user_streak(
      u.id,
      coalesce(s.timezone, 'UTC'),
      coalesce(s.weekly_goal, 3)::integer
    )
  from public.friendships f
  join auth.users u
    on u.id = case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end
  join public.profiles p on p.user_id = u.id
  left join public.user_streak_settings s on s.user_id = u.id
  where f.user_one_id = auth.uid() or f.user_two_id = auth.uid()
  order by lower(u.email);
$$;

revoke all on function public.list_my_friends() from public, anon;
grant execute on function public.list_my_friends() to authenticated;
