#!/usr/bin/env bash
# W01 POS staging: CANONICAL owned-disposable DB, lock+manifest before mutation, least privilege.
# No caller-supplied DB name. Adapted from the accepted MIG16 owned-disposable lifecycle.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
HOST=root@31.97.49.146
CNAME=supabase-db-zurmq2lrm9hj510fmnj1seqr
RUN=$(date -u +%Y%m%dT%H%M%SZ)_$$
OWNER="w01-pos-stage-${RUN}"
DB=$(printf '%s' "w01_pos_stage_${RUN}" | tr -cd 'a-z0-9_')   # canonical, allowlisted shape
[[ "$DB" =~ ^w01_pos_stage_[0-9]{14}_[0-9]+$ ]] || { echo "UNSAFE_DB_NAME"; exit 2; }
[ ${#DB} -le 63 ] || { echo "DB_NAME_TOO_LONG"; exit 2; }
LOCK=/tmp/w01-pos-stage.lock
OWNER_MARKER="$LOCK/manifest"
REMOTE_DIR="/tmp/${DB}-src"
LOCAL_DIR=""
LOCK_HELD=0; DB_OWNED=0; HOST_DIR_OWNED=0
sshb(){ ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "$1"; }
sqlp(){ sshb "docker exec -i $CNAME psql -U supabase_admin -d $DB -q -v ON_ERROR_STOP=1"; }
sqlpg(){ sshb "docker exec $CNAME psql -U supabase_admin -d postgres -tA -q -c \"$1\""; }
log(){ printf '%s\n' "$*" | tee -a "$ROOT/docs/execution/rehearsals/w01_pos_stage_setup.log"; }

finish(){
  local rc=$1; trap - EXIT
  local cleanup_rc=0
  [ -n "$LOCAL_DIR" ] && { rm -rf -- "$LOCAL_DIR" || cleanup_rc=1; }
  if [ "$rc" -eq 0 ] && [ "$cleanup_rc" -eq 0 ] && [ "${W01_POS_RETAIN:-0}" = "1" ] && [ "$LOCK_HELD" -eq 1 ]; then
    log "W01_POS_STAGE_RETAINED db=$DB lock=$LOCK owner=$OWNER"
    exit 0
  fi
  if [ "$DB_OWNED" -eq 1 ]; then
    sqlpg "DROP DATABASE IF EXISTS $DB" >/dev/null 2>&1 || cleanup_rc=1
    [ "$(sqlpg "select count(*) from pg_database where datname='$DB'")" = "0" ] || cleanup_rc=1
  fi
  [ "$HOST_DIR_OWNED" -eq 1 ] && { sshb "rm -rf $REMOTE_DIR" >/dev/null 2>&1 || cleanup_rc=1; }
  if [ "$cleanup_rc" -eq 0 ] && [ "$rc" -eq 0 ] && [ "$LOCK_HELD" -eq 1 ]; then
    sshb "rm -f $OWNER_MARKER && rmdir $LOCK" >/dev/null 2>&1 || cleanup_rc=1
    [ "$cleanup_rc" -eq 0 ] && log "W01_POS_STAGE_CLEANUP_OK" || log "W01_POS_STAGE_CLEANUP_FAIL $cleanup_rc"
  else
    log "W01_POS_STAGE_EVIDENCE_RETAINED rc=$rc cleanup=$cleanup_rc db=$DB"
  fi
  [ "$rc" -eq 0 ] && [ "$cleanup_rc" -eq 0 ] && exit 0 || exit 1
}
on_exit(){ local rc=$?; finish "$rc"; }

sshb "true" || { echo "SSH_UNREACHABLE"; exit 1; }
# Atomic exclusive lock + manifest BEFORE any mutation.
sshb "mkdir $LOCK 2>/dev/null" || { echo "STAGE_LOCK_HELD_OR_FOREIGN"; exit 2; }
LOCK_HELD=1
trap on_exit EXIT
sshb "printf '%s\\n' '$OWNER' '$DB' > $OWNER_MARKER" || { echo "MANIFEST_WRITE_FAIL"; exit 2; }
log "W01_POS_STAGE owner=$OWNER db=$DB lock=$LOCK"
# Refuse any pre-existing DB; a failed existence query is NOT absence.
N=$(sqlpg "select count(*) from pg_database where datname='$DB'") || { echo "EXISTENCE_QUERY_FAILED"; exit 1; }
[ "$N" = "0" ] || { echo "TARGET_DB_ALREADY_EXISTS"; exit 2; }

LOCAL_DIR=$(mktemp -d /tmp/w01-pos-stage.XXXXXX)
sshb "mkdir $REMOTE_DIR 2>/dev/null" || { echo "REMOTE_DIR_FOREIGN"; exit 2; }
HOST_DIR_OWNED=1
sqlpg "CREATE DATABASE $DB" >/dev/null || { echo "CREATE_FAILED_NO_DROP_SCHEDULED"; exit 1; }
DB_OWNED=1

sqlp <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, role text DEFAULT 'authenticated');
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid,
                  (current_setting('request.jwt.claims',true)::json->>'sub')::uuid) $$;
SQL

FILES="20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000013_payment_refund_finalize.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql 20260730000017_booking_reservation_invariant.sql 20260730000018_checkout_terminal_resolve.sql 20260730000019_split_reservation_confirm.sql 20260730000020_refund_authoritative_preflight.sql"
for f in $FILES; do
  src="supabase/migrations/$f"; [ -f "$src" ] || src="docs/execution/rehearsals/$f"
  [ -f "$src" ] || { echo "MISSING_PINNED_SOURCE $f"; exit 2; }
  [ "$f" = "20260730000001_foundation.sql" ] \
    && grep -v '^CREATE EXTENSION IF NOT EXISTS pg_cron;' "$src" > "$LOCAL_DIR/$f" \
    || cp "$src" "$LOCAL_DIR/$f"
  LH=$(sha256sum "$LOCAL_DIR/$f" | cut -d' ' -f1)
  scp -o BatchMode=yes -o ConnectTimeout=15 "$LOCAL_DIR/$f" "$HOST:$REMOTE_DIR/$f" >/dev/null || { echo "UPLOAD_FAIL $f"; exit 1; }
  RH=$(sshb "sha256sum $REMOTE_DIR/$f" | cut -d' ' -f1)
  [ "$LH" = "$RH" ] || { echo "HASH_MISMATCH $f"; exit 1; }
  # SQL is executed from local stdin; no shared container path is written.
  sqlp < "$LOCAL_DIR/$f" >/dev/null || { echo "MIGRATION_FAIL $f"; exit 1; }
  log "APPLIED $f sha=$LH"
done

# Seed synthetic staff fixture.
sqlp <<'SQL'
INSERT INTO auth.users(id,email,role) VALUES
 ('63f97f86-5e15-4ed4-baf2-3719fd5ce322','staff.qa@w01.test','authenticated'),
 ('92cb0a11-4adf-4c3a-b527-1025a9b95f12','manager.qa@w01.test','authenticated'),
 ('7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','customer.qa@w01.test','authenticated');
INSERT INTO public.venues(id,name,slug) VALUES ('aaaaaaaa-0000-0000-0000-000000000001','QA POS Venue','qa-pos-venue');
INSERT INTO public.venue_roles(id,user_id,venue_id,role) VALUES
 (gen_random_uuid(),'63f97f86-5e15-4ed4-baf2-3719fd5ce322','aaaaaaaa-0000-0000-0000-000000000001','owner'),
 (gen_random_uuid(),'92cb0a11-4adf-4c3a-b527-1025a9b95f12','aaaaaaaa-0000-0000-0000-000000000001','manager');
INSERT INTO public.venues(id,name,slug) VALUES ('aaaaaaaa-0000-0000-0000-000000000002','Other Venue','other-venue');
INSERT INTO public.venue_roles(id,user_id,venue_id,role) VALUES
 (gen_random_uuid(),'7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000002','owner');
INSERT INTO public.courts(id,venue_id,name,court_type,is_active) VALUES ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','QA Court','futsal',true);
ALTER TABLE public.court_slots ADD COLUMN IF NOT EXISTS start_time time, ADD COLUMN IF NOT EXISTS end_time time;
INSERT INTO public.court_slots(id,court_id,start_time,end_time) VALUES
 ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001','10:00','12:00'),
 ('cccccccc-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000001','13:00','15:00'),
 ('cccccccc-0000-0000-0000-000000000003','bbbbbbbb-0000-0000-0000-000000000001','16:00','18:00');
INSERT INTO public.pricing_rules(id,court_id,day_type,base_price,is_active,priority,name)
 VALUES (gen_random_uuid(),'bbbbbbbb-0000-0000-0000-000000000001','weekday',150000,true,1,'QA Weekday'),
        (gen_random_uuid(),'bbbbbbbb-0000-0000-0000-000000000001','weekend',150000,true,1,'QA Weekend');
INSERT INTO public.shifts(id,venue_id,staff_id,status) VALUES ('dddddddd-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','63f97f86-5e15-4ed4-baf2-3719fd5ce322','open');
INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
 VALUES ('eeeeeeee-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',CURRENT_DATE,'10:00','12:00',2,150000,150000,'confirmed');
SQL

# LEAST PRIVILEGE: no broad FUNCTION grants, no ALL TABLES to public roles.
# Payment RPCs stay exactly as migrations granted them (service_role only).
sqlp <<'SQL'
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
-- Explicit allowlist only; never SELECT ALL TABLES and never auth.* read for public roles.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['venues','venue_roles','courts','court_slots','pricing_rules','shifts',
    'bookings','pos_transactions','members','membership_plans','invoices','payment_records','payment_intents']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated, service_role', t);
    END IF;
  END LOOP;
END $$;
GRANT INSERT, UPDATE, SELECT ON public.bookings, public.pos_transactions, public.shifts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.doku_refund_attempts, public.refunds, public.pos_transactions, public.bookings, public.payment_records, public.invoices, public.payment_intents TO service_role;
SQL
log "W01_POS_STAGE_READY db=$DB"
