#!/bin/sh
# Dumps the database once a day. A dump is written under a temporary name first,
# so a half-written file is never mistaken for a backup.
set -eu

while true; do
  stamp=$(date +%Y-%m-%d_%H%M)
  if pg_dump --format=custom --file="/backups/.listify-$stamp.partial"; then
    mv "/backups/.listify-$stamp.partial" "/backups/listify-$stamp.dump"
    echo "backup written: listify-$stamp.dump"
    find /backups -name 'listify-*.dump' -mtime "+${BACKUP_KEEP_DAYS}" -delete
  else
    rm -f "/backups/.listify-$stamp.partial"
    echo "backup failed" >&2
  fi
  sleep 86400
done
