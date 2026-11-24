#!/usr/bin/env bash
set -uo pipefail
: "${W02_STAGE_OWNER:?required}"
LOCK=/tmp/w02-app-stage.lock
ssh -o ConnectTimeout=15 root@31.97.49.146 "mkdir $LOCK 2>/dev/null" || { echo STAGE_LOCK_HELD; exit 5; }
trap 'ssh -o ConnectTimeout=15 root@31.97.49.146 "rmdir $LOCK" >/dev/null 2>&1 || true' EXIT
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr; APP=w02_app_stage
docker exec "$DB" psql -U postgres -d postgres -q -c "DROP DATABASE IF EXISTS $APP;" -c "CREATE DATABASE $APP;" >/dev/null
docker exec -i "$DB" psql -U postgres -d "$APP" -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
SQL
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000007_academy.sql; do
  docker cp "/tmp/w02appmig/$f" "$DB:/tmp/_r.sql" >/dev/null
  docker exec "$DB" psql -U postgres -d "$APP" -q -v ON_ERROR_STOP=1 -1 -f /tmp/_r.sql >/dev/null 2>&1 || { echo "FAIL base $f"; exit 2; }
done
ok=0
for f in $(ls /tmp/w02juaramig/*.sql | sort); do
  docker cp "$f" "$DB:/tmp/_j.sql" >/dev/null
  docker exec "$DB" psql -U postgres -d "$APP" -q -v ON_ERROR_STOP=1 -f /tmp/_j.sql >/dev/null 2>&1 || { echo "FAIL juara $(basename $f)"; ok=1; }
done
[ "$ok" -eq 0 ] && echo STAGING_SCHEMA_OK
test "$ok" -eq 0 || exit 4
docker exec "$DB" psql -U postgres -d "$APP" -tA -q -c "select (select count(*) from information_schema.tables where table_schema='public' and table_name like 'juara_%')||' juara tables, '||(select count(*) from information_schema.tables where table_schema='public' and table_name not like 'juara_%')||' base tables'"
