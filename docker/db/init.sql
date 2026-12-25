-- Runs once, when the database files are created. The backend is not a superuser, so row level
-- security keeps applying to it. The last two roles are the ones server/migrations expects.
\getenv password DB_PASSWORD
create role workoutlogger login password :'password';
create role anon nologin admin workoutlogger;
create role authenticated nologin admin workoutlogger;
create database workoutlogger owner workoutlogger;

-- The superuser then only works from inside the container
alter role postgres password null;
