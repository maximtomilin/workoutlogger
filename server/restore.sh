#!/bin/sh
# Puts a backup back: sh restore.sh <file.dump.gpg>
# The current database is not deleted, but renamed.
set -eu
file=$(realpath "$1")
cd "$(dirname "$0")"

database=workoutlogger
owner=workoutlogger
restored=${database}_restored
aside="${database}_until_$(date +%Y%m%d_%H%M%S)"

# A backup has no roles. On a new phone the ones that the server normally makes are missing.
psql --quiet --set ON_ERROR_STOP=1 postgres <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin admin $owner;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin admin $owner;
  end if;
end \$\$;
SQL

dropdb --if-exists "$restored" # left over when an earlier restore failed
createdb --owner="$owner" "$restored"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file backup-password --decrypt "$file" |
  pg_restore --exit-on-error --single-transaction --dbname="$restored"

service="${PREFIX:-}/var/service/workout-api"
if [ -d "$service" ]; then
  sv stop "$service"
fi
if psql --list --quiet --tuples-only --no-align | grep -q "^$database|"; then
  psql --quiet postgres --command "alter database $database rename to $aside"
  echo "The database from before is now called $aside."
fi
psql --quiet postgres --command "alter database $restored rename to $database"
if [ -d "$service" ]; then
  sv start "$service"
fi
echo "Restored $(basename "$file")."
