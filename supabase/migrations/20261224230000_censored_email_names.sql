-- Friends see a user without a screen name as the start of their email, never the full address.
-- test.user@example.com becomes test.u***
-- Shows at most 6 characters and at most two thirds of the part before the @.
create or replace function public.mask_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(local_part, least(6, char_length(local_part) * 2 / 3)) || '***'
  from (select split_part(coalesce(p_email, ''), '@', 1) as local_part) as parts;
$$;

revoke all on function public.mask_email(text) from public, anon, authenticated;

create or replace function public.list_my_friends()
returns table (user_id uuid, display_name text, friend_code text, streak_count integer)
language sql
security definer
set search_path = ''
as $$
  select
    case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end,
    coalesce(nullif(p.display_name, ''), public.mask_email(u.email)),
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
  order by lower(coalesce(nullif(p.display_name, ''), public.mask_email(u.email)));
$$;

create or replace function public.list_friend_requests()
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
    coalesce(nullif(p.display_name, ''), public.mask_email(u.email)),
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
