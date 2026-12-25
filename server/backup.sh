#!/bin/sh
# Makes an encrypted copy of the database and puts it in Google Drive.
#   sh backup.sh        make one now
#   sh backup.sh daily  keep running and make one every day, for the background service
set -eu
script=$(realpath "$0")
cd "${BACKUP_FOLDER:-$(dirname "$0")}" # Docker keeps the password and settings in another folder

database=workoutlogger
drive="gdrive:Workout Logger backups"
password=backup-password
last=last-backup # holds the date of the last backup

backup() {
  name="$database-$(date +%Y-%m-%d-%H%M%S).dump.gpg"
  folder=$(mktemp -d)
  trap 'rm -rf "$folder"' EXIT

  pg_dump --format=custom "$database" |
    gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$password" --symmetric --output "$folder/$name"
  # Reads the whole copy back, so a broken or incomplete one is never uploaded
  gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$password" --decrypt "$folder/$name" |
    pg_restore --file=/dev/null

  rclone copy "$folder/$name" "$drive"
  date +%Y-%m-%d > "$last"
  echo "Backed up to Google Drive: $name"

  # Only after a good backup, so the old ones stay when backups stop working
  rclone delete --min-age 30d --include "$database-*.dump.gpg" "$drive"
}

if [ "${1:-}" = daily ]; then
  while true; do
    if [ "$(cat "$last" 2>/dev/null)" != "$(date +%Y-%m-%d)" ]; then
      sh "$script" || echo "The backup failed. Trying again in an hour."
    fi
    sleep 3600
  done
fi

if [ ! -s "$password" ]; then
  echo "$PWD/$password is missing. The setup guide shows how to make it."
  exit 1
fi
backup
