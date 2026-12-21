alter table public.profiles
  add column display_name text,
  add constraint profiles_display_name_check
    check (
      display_name is null
      or (
        display_name = btrim(display_name)
        and char_length(display_name) between 1 and 32
      )
    );

create or replace function public.get_my_display_name()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_display_name text;
begin
  if v_user_id is null then
    raise exception 'Sign in to view your screen name.';
  end if;

  select display_name into v_display_name
  from public.profiles
  where user_id = v_user_id;

  return v_display_name;
end;
$$;

create or replace function public.save_my_display_name(p_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_display_name text := nullif(btrim(p_display_name), '');
begin
  if v_user_id is null then
    raise exception 'Sign in to save your screen name.';
  end if;

  if v_display_name is null then
    raise exception 'Enter a screen name.';
  end if;

  if char_length(v_display_name) > 32 then
    raise exception 'Screen names must be 32 characters or fewer.';
  end if;

  update public.profiles
  set display_name = v_display_name
  where user_id = v_user_id;

  if not found then
    raise exception 'Your profile could not be found.';
  end if;
end;
$$;

drop function public.list_my_friends();

create function public.list_my_friends()
returns table (user_id uuid, display_name text, friend_code text, streak_count integer)
language sql
security definer
set search_path = ''
as $$
  select
    case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end,
    coalesce(nullif(p.display_name, ''), u.email::text),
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
  order by lower(coalesce(nullif(p.display_name, ''), u.email::text));
$$;

drop function public.list_friend_requests();

create function public.list_friend_requests()
returns table (
  request_id uuid,
  user_id uuid,
  display_name text,
  friend_code text,
  direction text,
  created_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    r.id,
    case when r.recipient_id = auth.uid() then r.sender_id else r.recipient_id end,
    coalesce(nullif(p.display_name, ''), u.email::text),
    p.friend_code,
    case when r.recipient_id = auth.uid() then 'incoming' else 'outgoing' end,
    r.created_at
  from public.friend_requests r
  join auth.users u
    on u.id = case when r.recipient_id = auth.uid() then r.sender_id else r.recipient_id end
  join public.profiles p on p.user_id = u.id
  where r.status = 'pending'
    and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
  order by r.created_at;
$$;

revoke all on function public.get_my_display_name() from public, anon;
revoke all on function public.save_my_display_name(text) from public, anon;
revoke all on function public.list_my_friends() from public, anon;
revoke all on function public.list_friend_requests() from public, anon;

grant execute on function public.get_my_display_name() to authenticated;
grant execute on function public.save_my_display_name(text) to authenticated;
grant execute on function public.list_my_friends() to authenticated;
grant execute on function public.list_friend_requests() to authenticated;
