#!/bin/sh
# Dumps the database once a day. A dump is written under a temporary name first,
# so a half-written file is never mistaken for a backup.
set -eu

# After a restart the database may not accept connections yet.
until pg_isready --quiet; do sleep 5; done

while true; do
  stamp=$(date +%Y-%m-%d_%H%M)
  if pg_dump --format=custom --file="/backups/.listify-$stamp.partial"; then
    mv "/backups/.listify-$stamp.partial" "/backups/listify-$stamp.dump"
    echo "backup written: listify-$stamp.dump"
    find /backups -name 'listify-*.dump' -mtime "+${BACKUP_KEEP_DAYS}" -delete
    sleep 86400
  else
    rm -f "/backups/.listify-$stamp.partial"
    echo "backup failed, trying again in 5 minutes" >&2
    sleep 300
  fi
done
