#!/usr/bin/env bash
# Build ONE owned W01 POS staging DB with full migration set (MIG16-compatible) + synthetic staff fixture.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
HOST=root@31.97.49.146
CNAME=supabase-db-zurmq2lrm9hj510fmnj1seqr
DB=${1:-w01_pos_stage_final}
sshb(){ ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "$1"; }
sqlp(){ sshb "docker exec -i $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1"; }
echo "STAGE_DB=$DB owner=$(date -u +%Y%m%dT%H%M%SZ)-$$"
sshb "docker exec $CNAME psql -U postgres -d postgres -q -c \"DROP DATABASE IF EXISTS $DB;\" -c 'CREATE DATABASE $DB;'"
sqlp <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, role text DEFAULT 'authenticated');
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid,
                  (current_setting('request.jwt.claims',true)::json->>'sub')::uuid) $$;
SQL
LOCAL=$(mktemp -d /tmp/w01-pos-stage.XXXXXX)
trap 'rm -rf "$LOCAL"' EXIT
FILES="20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000013_payment_refund_finalize.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql"
for f in $FILES; do
  src="supabase/migrations/$f"; [ -f "$src" ] || src="docs/execution/rehearsals/$f"
  [ -f "$src" ] || { echo "MISSING $f"; exit 2; }
  if [ "$f" = "20260730000001_foundation.sql" ]; then
    grep -v '^CREATE EXTENSION IF NOT EXISTS pg_cron;' "$src" > "$LOCAL/$f"
  else cp "$src" "$LOCAL/$f"; fi
  sshb "mkdir -p /tmp/w01-pos-stage-src"
  scp -o BatchMode=yes -o ConnectTimeout=15 "$LOCAL/$f" "$HOST:/tmp/w01-pos-stage-src/$f" >/dev/null
  sshb "docker cp /tmp/w01-pos-stage-src/$f $CNAME:/tmp/_m.sql" >/dev/null
  if ! sqlp < "$LOCAL/$f" >/tmp/w01-stage-apply.out 2>&1; then echo "APPLY_FAIL $f $(head -c 200 /tmp/w01-stage-apply.out)"; exit 3; fi
  echo "APPLIED $f"
done
sqlp <<'SQL'
INSERT INTO auth.users(id,email,role) VALUES
 ('63f97f86-5e15-4ed4-baf2-3719fd5ce322','staff.qa@w01.test','authenticated'),
 ('92cb0a11-4adf-4c3a-b527-1025a9b95f12','manager.qa@w01.test','authenticated'),
 ('7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','customer.qa@w01.test','authenticated');
INSERT INTO public.venues(id,name,slug) VALUES ('aaaaaaaa-0000-0000-0000-000000000001','QA POS Venue','qa-pos-venue');
INSERT INTO public.venue_roles(id,user_id,venue_id,role) VALUES
 (gen_random_uuid(),'63f97f86-5e15-4ed4-baf2-3719fd5ce322','aaaaaaaa-0000-0000-0000-000000000001','owner'),
 (gen_random_uuid(),'92cb0a11-4adf-4c3a-b527-1025a9b95f12','aaaaaaaa-0000-0000-0000-000000000001','manager');
INSERT INTO public.courts(id,venue_id,name,court_type,is_active) VALUES ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','QA Court','futsal',true);
ALTER TABLE public.court_slots ADD COLUMN IF NOT EXISTS start_time time, ADD COLUMN IF NOT EXISTS end_time time;
INSERT INTO public.court_slots(id,court_id,start_time,end_time) VALUES
 ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001','10:00','12:00'),
 ('cccccccc-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000001','13:00','15:00');
INSERT INTO public.pricing_rules(id,court_id,day_type,base_price,is_active,priority,name)
 VALUES (gen_random_uuid(),'bbbbbbbb-0000-0000-0000-000000000001','weekday',150000,true,1,'QA Weekday'),
        (gen_random_uuid(),'bbbbbbbb-0000-0000-0000-000000000001','weekend',150000,true,1,'QA Weekend');
INSERT INTO public.shifts(id,venue_id,staff_id,status) VALUES ('dddddddd-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','63f97f86-5e15-4ed4-baf2-3719fd5ce322','open');
INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
 VALUES ('eeeeeeee-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',CURRENT_DATE,'10:00','12:00',2,150000,150000,'confirmed');
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role,w01_pos_rest;
GRANT ALL ON ALL TABLES IN SCHEMA public,auth TO anon,authenticated,service_role,w01_pos_rest;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public,auth TO anon,authenticated,service_role,w01_pos_rest;
SELECT 'W01_POS_STAGE_READY';
SQL
echo "STAGE_READY $DB"
