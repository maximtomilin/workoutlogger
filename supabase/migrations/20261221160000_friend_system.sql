create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  friend_code text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  constraint profiles_friend_code_format check (friend_code ~ '^[A-F0-9]{12}$')
);

insert into public.profiles (user_id)
select id
from auth.users
on conflict (user_id) do nothing;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;

create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (sender_id <> recipient_id),
  constraint friend_requests_sender_recipient_unique unique (sender_id, recipient_id)
);

create unique index friend_requests_one_pending_per_pair_idx
  on public.friend_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id))
  where status = 'pending';

create index friend_requests_recipient_status_idx
  on public.friend_requests (recipient_id, status);

create table public.friendships (
  user_one_id uuid not null references auth.users(id) on delete cascade,
  user_two_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_one_id, user_two_id),
  constraint friendships_ordered_users check (user_one_id < user_two_id)
);

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;

revoke all on public.profiles, public.friend_requests, public.friendships
  from anon, authenticated;

create or replace function public.get_my_friend_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_friend_code text;
begin
  if v_user_id is null then
    raise exception 'Sign in to view your friend code.';
  end if;

  select friend_code into v_friend_code
  from public.profiles
  where user_id = v_user_id;

  if v_friend_code is null then
    raise exception 'Your friend code is not available.';
  end if;

  return v_friend_code;
end;
$$;

create or replace function public.list_my_friends()
returns table (user_id uuid, email text, friend_code text)
language sql
security definer
set search_path = ''
as $$
  select
    case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end,
    u.email::text,
    p.friend_code
  from public.friendships f
  join auth.users u
    on u.id = case when f.user_one_id = auth.uid() then f.user_two_id else f.user_one_id end
  join public.profiles p on p.user_id = u.id
  where f.user_one_id = auth.uid() or f.user_two_id = auth.uid()
  order by lower(u.email);
$$;

create or replace function public.list_friend_requests()
returns table (
  request_id uuid,
  user_id uuid,
  email text,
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
    u.email::text,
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

create or replace function public.send_friend_request(p_friend_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_id uuid := auth.uid();
  v_recipient_id uuid;
begin
  if v_sender_id is null then
    raise exception 'Sign in before sending a friend request.';
  end if;

  if p_friend_code is null or btrim(p_friend_code) = '' then
    raise exception 'Enter a friend code.';
  end if;

  select user_id into v_recipient_id
  from public.profiles
  where friend_code = upper(btrim(p_friend_code));

  if v_recipient_id is null then
    raise exception 'That friend code was not found.';
  end if;

  if v_recipient_id = v_sender_id then
    raise exception 'You cannot send a friend request to yourself.';
  end if;

  if exists (
    select 1
    from public.friendships
    where user_one_id = least(v_sender_id, v_recipient_id)
      and user_two_id = greatest(v_sender_id, v_recipient_id)
  ) then
    raise exception 'You are already friends with this user.';
  end if;

  if exists (
    select 1 from public.friend_requests
    where status = 'pending'
      and (
        (sender_id = v_sender_id and recipient_id = v_recipient_id)
        or (sender_id = v_recipient_id and recipient_id = v_sender_id)
      )
  ) then
    raise exception 'A friend request is already pending for this user.';
  end if;

  begin
    insert into public.friend_requests (sender_id, recipient_id)
    values (v_sender_id, v_recipient_id)
    on conflict (sender_id, recipient_id) do update
      set status = 'pending', created_at = now(), updated_at = now()
      where public.friend_requests.status = 'declined';
  exception when unique_violation then
    raise exception 'A friend request is already pending for this user.';
  end;
end;
$$;

create or replace function public.respond_to_friend_request(
  p_request_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_sender_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in before responding to a friend request.';
  end if;

  update public.friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      updated_at = now()
  where id = p_request_id
    and recipient_id = v_user_id
    and status = 'pending'
  returning sender_id into v_sender_id;

  if v_sender_id is null then
    raise exception 'This friend request is no longer available.';
  end if;

  if p_accept then
    insert into public.friendships (user_one_id, user_two_id)
    values (least(v_user_id, v_sender_id), greatest(v_user_id, v_sender_id))
    on conflict do nothing;
  end if;
end;
$$;

revoke all on function public.get_my_friend_code() from public, anon;
revoke all on function public.list_my_friends() from public, anon;
revoke all on function public.list_friend_requests() from public, anon;
revoke all on function public.send_friend_request(text) from public, anon;
revoke all on function public.respond_to_friend_request(uuid, boolean) from public, anon;

grant execute on function public.get_my_friend_code() to authenticated;
grant execute on function public.list_my_friends() to authenticated;
grant execute on function public.list_friend_requests() to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_to_friend_request(uuid, boolean) to authenticated;
