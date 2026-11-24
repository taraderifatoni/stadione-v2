#!/usr/bin/env bash
set -uo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr; APP=w02_app_stage
ok=0
for f in $(ls /tmp/w02juaramig/*.sql | sort); do
  docker cp "$f" "$DB:/tmp/_j.sql" >/dev/null
  docker exec "$DB" psql -U postgres -d "$APP" -q -v ON_ERROR_STOP=1 -f /tmp/_j.sql >/dev/null 2>&1 || { echo "FAIL $(basename $f)"; ok=1; }
done
[ "$ok" -eq 0 ] && echo JUARA_SCHEMA_OK
docker exec "$DB" psql -U postgres -d "$APP" -tA -q -c "select count(*) from information_schema.tables where table_schema='public' and table_name like 'juara_%'"
