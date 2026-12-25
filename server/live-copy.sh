#!/bin/sh
# Keeps a live copy of the mini PC's database on this phone. docker/README.md shows how to set it up.
#   sh live-copy.sh            follow the mini PC, for the background service
#   sh live-copy.sh status     show how the copy is doing
#   sh live-copy.sh take-over  make the copy this phone's own database, when the mini PC is broken
#
# Each copy is a database with its own name. One that is finished has a comment, which holds the
# version of the tables it was made from. Postgres doesn't pass on changes to the tables themselves,
# so when that version changes, a new copy is made. The one before it is kept, but no longer changes.
set -eu
cd "$(dirname "$0")"

database=workoutlogger
port=5433 # the mini PC's database, through SSH

here() { psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --dbname="$@"; }
there() { PGPASSWORD=$LIVE_COPY_PASSWORD PGCONNECT_TIMEOUT=10 "$@" --host=127.0.0.1 --port=$port --username=live_copy --dbname=$database; }
ask() { there psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --command="$1"; }

copies() { # copies <condition>: newest first
  here postgres --command="select datname from (
      select datname, shobj_description(oid, 'pg_database') as version from pg_database
    ) d where datname like '${database}\_copy\_%' and $1 order by datname desc"
}
newest() { copies 'version is not null' | head -n 1; }

stop_following() { # works without the mini PC too
  here "$1" --command="select format('alter subscription %1\$I disable; alter subscription %1\$I set (slot_name = none); drop subscription %1\$I;', subname)
    from pg_subscription where subdbid = (select oid from pg_database where datname = current_database())" |
    here "$1"
}

make_copy() { # make_copy <version>
  for unfinished in $(copies 'version is null'); do
    stop_following "$unfinished"
    dropdb --force "$unfinished"
  done

  new="${database}_copy_$(date +%Y%m%d_%H%M%S)"
  echo "Making a new copy: $new"
  createdb --owner=$database "$new"
  tables=$(mktemp)
  trap 'rm -f "$tables"' EXIT
  there pg_dump --schema-only --no-publications > "$tables"
  here "$new" --file="$tables" > /dev/null
  here "$new" <<SQL
create subscription $new
  connection 'host=127.0.0.1 port=$port dbname=$database user=live_copy password=$LIVE_COPY_PASSWORD'
  publication live_copy;
SQL
  tries=0
  while [ "$(here "$new" --command="select count(*) from pg_subscription_rel where srsubstate <> 'r'")" != 0 ]; do
    tries=$((tries + 1))
    if [ $tries -gt 300 ]; then
      echo "Copying takes too long. Look in the Postgres log."
      exit 1
    fi
    sleep 1
  done
  here postgres --command="comment on database $new is '$1'"

  for old in $(copies 'version is not null' | tail -n +2); do
    stop_following "$old"
  done
  for old in $(copies 'version is not null' | tail -n +3); do
    dropdb --force "$old"
  done
  echo "The copy is ready and follows the mini PC."
}

check() {
  version=$(ask "select md5(string_agg(name, ',' order by name)) from public.schema_migrations")
  if [ -z "$version" ]; then
    echo "The mini PC's database has no tables yet."
    exit 1
  fi
  copy=$(newest)
  # The mini PC forgets the copy when the phone was away for too long, or when its database was replaced
  known=$(ask "select count(*) from pg_replication_slots where slot_name = '$copy' and invalidation_reason is null")
  if [ "$known" = 0 ] || [ "$(copies "version = '$version'" | head -n 1)" != "$copy" ]; then
    make_copy "$version"
    copy=$(newest)
  fi
  # Without this the mini PC keeps changes for copies that no longer follow it
  ask "select pg_drop_replication_slot(slot_name) from pg_replication_slots
    where slot_name like '${database}\_copy\_%' and slot_name <> '$copy' and not active" > /dev/null
}

follow() {
  tunnel=
  trap '[ -z "$tunnel" ] || kill "$tunnel" 2> /dev/null || true' EXIT
  trap 'exit 0' INT TERM
  last=
  while true; do
    if [ -z "$tunnel" ] || ! kill -0 "$tunnel" 2> /dev/null; then
      ssh -N -o BatchMode=yes -o ConnectTimeout=10 -o ExitOnForwardFailure=yes \
        -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
        -L 127.0.0.1:$port:127.0.0.1:$port "$MINI_PC" &
      tunnel=$!
      sleep 5
    fi
    if message=$(sh live-copy.sh check 2>&1); then
      message=${message:-The copy follows the mini PC.}
    fi
    # Only what is new, or a mini PC that is off would fill the log
    if [ "$message" != "$last" ]; then
      echo "$message"
    fi
    last=$message
    sleep 60 &
    wait $!
  done
}

status() {
  copy=$(newest)
  if [ -z "$copy" ]; then
    echo "There is no copy yet."
    exit 1
  fi
  echo "Copy:             $copy"
  here "$copy" <<'SQL'
select 'Last heard from:  ' || coalesce(
  (select date_trunc('second', now() - last_msg_receipt_time) || ' ago'
   from pg_stat_subscription where subname = current_database() and pid is not null and relid is null),
  'not connected to the mini PC now');
select 'In it:            ' || (select count(*) from auth.users) || ' accounts, '
  || (select count(*) from public.workout_sessions) || ' workouts, '
  || (select count(*) from public.logged_sets) || ' sets';
select 'Newest workout:   ' || coalesce(max(started_at)::text, 'none') from public.workout_sessions;
SQL
}

rename() { # rename <from> <to>
  tries=0
  # Postgres needs a moment to close the last connections
  until here postgres --command="alter database $1 rename to $2" 2> /dev/null; do
    tries=$((tries + 1))
    if [ $tries -gt 15 ]; then
      here postgres --command="alter database $1 rename to $2" # shows why
      return
    fi
    sleep 1
  done
}

take_over() {
  copy=$(newest)
  if [ -z "$copy" ]; then
    echo "There is no finished copy. Restore a backup instead."
    exit 1
  fi
  # An older copy no longer changes, so it must never replace a newer database by accident
  if [ "$(here postgres --command="select count(*) from pg_subscription where subname = '$copy'")" = 0 ]; then
    echo "$copy is an old copy that doesn't follow the mini PC. Did this phone take over already?"
    exit 1
  fi
  services="${PREFIX:-}/var/service"
  for name in workout-live-copy workout-api; do
    if [ -d "$services/$name" ]; then
      touch "$services/$name/down" # stays off after a restart
      sv stop "$services/$name"
    fi
  done

  stop_following "$copy"
  if [ "$(here postgres --command="select count(*) from pg_database where datname = '$database'")" = 1 ]; then
    aside="${database}_until_$(date +%Y%m%d_%H%M%S)"
    rename "$database" "$aside"
    echo "The database this phone had before is now called $aside."
  fi
  rename "$copy" "$database"
  here postgres --command="comment on database $database is null"

  if [ -d "$services/workout-api" ]; then
    rm -f "$services/workout-api/down"
    sv start "$services/workout-api"
  fi
  echo "This phone now has its own database. Next, point the public address at the phone."
}

case "${1:-follow}" in
  status) status ;;
  take-over) take_over ;;
  check | follow)
    if [ ! -s live-copy.env ]; then
      echo "server/live-copy.env is missing. docker/README.md shows how to make it."
      exit 1
    fi
    . ./live-copy.env
    "${1:-follow}"
    ;;
  *) echo "Unknown: $1. Use status or take-over, or nothing to follow the mini PC." && exit 1 ;;
esac
