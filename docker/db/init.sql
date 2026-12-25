-- Runs once, when the database files are created. The backend is not a superuser, so row level
-- security keeps applying to it. The last two roles are the ones server/migrations expects.
\getenv password DB_PASSWORD
create role workoutlogger login password :'password';
create role anon nologin admin workoutlogger;
create role authenticated nologin admin workoutlogger;
create database workoutlogger owner workoutlogger;

-- For the live copy on the phone. It can read everything, and can't sign in until it has a password.
create role live_copy login replication bypassrls in role pg_read_all_data;
\connect workoutlogger
create publication live_copy for all tables;

-- The superuser then only works from inside the container
alter role postgres password null;
