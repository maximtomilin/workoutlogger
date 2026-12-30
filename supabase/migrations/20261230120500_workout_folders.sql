-- Folders that group workouts, such as push/pull/legs. A workout is in one folder or in none.
create table public.workout_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index workout_folders_owner_id_idx on public.workout_folders(owner_id);

alter table public.workout_folders enable row level security;
revoke all on public.workout_folders from anon;
grant select, insert, update, delete on public.workout_folders to authenticated;

create policy workout_folders_owner_access on public.workout_folders
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Includes the owner, so a workout can't be put in someone else's folder. Deleting a folder keeps
-- its workouts.
alter table public.workouts
  add column folder_id uuid,
  add constraint workouts_folder_fkey foreign key (folder_id, owner_id)
    references public.workout_folders(id, owner_id) on delete set null (folder_id);

create index workouts_folder_id_idx on public.workouts(folder_id);
