#!/bin/sh
# Gets the newest server and web app, and restarts what runs in the background.
set -eu

# In a function, because "git pull" can replace this file while it runs
update() {
  cd "$(dirname "$0")"
  git pull --ff-only
  npm ci --omit=dev

  # GitHub builds the web app and keeps only the newest one on this branch
  git fetch --force origin web-build:refs/remotes/origin/web-build
  rm -rf web.new
  mkdir web.new
  git -C .. archive --output=server/web.tar origin/web-build
  tar -xf web.tar -C web.new
  rm web.tar
  rm -rf web
  mv web.new web

  for name in workout-api workout-backup; do
    service="${PREFIX:-}/var/service/$name"
    if [ -d "$service" ]; then
      sv restart "$service"
    fi
  done
  echo "Up to date."
}

update
exit
