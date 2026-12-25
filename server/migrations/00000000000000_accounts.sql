-- Stands in for the parts of Supabase that supabase/migrations relies on: the anon and
-- authenticated roles, auth.users and auth.uid(). Runs before those migrations.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  -- The API switches to this role for every request, so that row level security applies
  execute format('grant authenticated to %I', current_user);
end;
$$;

create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  password_hash text not null,
  user_metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create unique index users_email_idx on auth.users (email);

-- One row for each device that is signed in. Only a hash of its token is stored.
create table auth.sessions (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index sessions_user_id_idx on auth.sessions (user_id);

-- The signed-in user, set by the API at the start of each request
create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

-- No access to the tables: signed-in users only get auth.uid()
grant usage on schema auth, public to anon, authenticated;
