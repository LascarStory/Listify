#!/bin/sh
# Makes a one-time link, valid for one hour, that lets someone choose a new password.
# Listify sends no email, so whoever runs the server passes the link on.
#
#   ./reset-password.sh someone@example.com
#
# On older NAS models: COMPOSE="sudo docker-compose" ./reset-password.sh someone@example.com
set -eu

email=${1:?usage: ./reset-password.sh email}
cd "$(dirname "$0")"
address=$(sed -n 's/^APP_URL=//p' .env | tail -n 1 | tr -d "\"'\r")

# psql quotes :'email' itself, so the address cannot change the query.
token=$(${COMPOSE:-docker compose} exec -T db \
  psql -U listify -d listify -qtA -v ON_ERROR_STOP=1 -v email="$email" <<'SQL'
insert into verification (id, identifier, value, expires_at)
select gen_random_uuid()::text,
       'reset-password:' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
       id,
       now() + interval '1 hour'
from "user" where email = lower(:'email')
returning substr(identifier, 16);
SQL
)

if [ -z "$token" ]; then
  echo "No account uses $email" >&2
  exit 1
fi
echo "${address%/}/reset/$token"
