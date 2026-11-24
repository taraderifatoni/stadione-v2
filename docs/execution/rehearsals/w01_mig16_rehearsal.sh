#!/usr/bin/env bash
# W01 MIG16 rehearsal on a DISPOSABLE, run-owned DB. Never drops anything it did not create.
set -euo pipefail
HOST=${W01_DB_HOST:-root@31.97.49.146}
CNAME=supabase-db-zurmq2lrm9hj510fmnj1seqr
RUN=${W01_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
# Canonical lowercase identity: unquoted CREATE folds to lowercase, so use one validated form.
RUN=$(printf '%s' "$RUN" | tr 'A-Z' 'a-z')
[[ "$RUN" =~ ^[0-9]{8}t[0-9]{6}z-[0-9]+$ ]] || { echo "MIG16_FAIL invalid run id"; exit 2; }
OWNER="w01-mig16-${RUN}"
DB="w01_mig16_${RUN//-/}"          # no truncation: one-to-one with the lock
LOCK="/tmp/${OWNER}.lock"
REMOTE_DIR="/tmp/${OWNER}-host"; C_REMOTE="/tmp/${OWNER}-container"
[ ${#DB} -le 63 ] || { echo "MIG16_FAIL DB name over 63 bytes"; exit 2; }
LOG="docs/execution/rehearsals/w01_mig16_${RUN}.log"
: > "$LOG"
say(){ printf '%s\n' "$*" | tee -a "$LOG"; }
die(){ say "MIG16_FAIL $*"; exit 1; }

# Ownership state, all zero until positively established.
LOCAL_DIR=""
LOCK_ACQUIRED=0; DB_OWNED=0; HOST_DIR_OWNED=0; CONT_DIR_OWNED=0; FAILS=0
[[ -z "${W01_STAGE:-}" ]] || die "W01_STAGE override refused"

sshb(){ ssh -o BatchMode=yes -o ConnectTimeout=8 "$HOST" "$1"; }
sql1(){ sshb "docker exec $CNAME psql -U postgres -d postgres -tA -q -c \"$1\""; }
sqlDB(){ sshb "docker exec $CNAME psql -X -v ON_ERROR_STOP=1 -U postgres -d $DB -tA -q -c \"$1\""; }

finish(){
  local rc=$1; trap - EXIT
  local cleanup_rc=0
  if [ -n "$LOCAL_DIR" ]; then rm -rf -- "$LOCAL_DIR" || cleanup_rc=1; fi
  if [ "$DB_OWNED" -eq 1 ]; then
    sql1 "DROP DATABASE IF EXISTS $DB" >/dev/null 2>&1 || cleanup_rc=1
    N=$(sql1 "select count(*) from pg_database where datname='$DB'" 2>/dev/null) || cleanup_rc=1
    [ "$N" = "0" ] || cleanup_rc=1
  fi
  [ "$CONT_DIR_OWNED" -eq 1 ] && { sshb "docker exec $CNAME rm -rf $C_REMOTE" >/dev/null 2>&1 || cleanup_rc=1; }
  [ "$HOST_DIR_OWNED" -eq 1 ] && { sshb "rm -rf $REMOTE_DIR" >/dev/null 2>&1 || cleanup_rc=1; }
  # Lock/manifest are removed LAST, only after verified cleanup and no failures.
  if [ "$cleanup_rc" -eq 0 ] && [ "$rc" -eq 0 ] && [ "$LOCK_ACQUIRED" -eq 1 ]; then
    sshb "rm -f $LOCK/manifest && rmdir $LOCK" >/dev/null 2>&1 || cleanup_rc=1
    [ "$cleanup_rc" -eq 0 ] && say MIG16_CLEANUP_OK || say "MIG16_CLEANUP_FAIL rc=$cleanup_rc"
  else
    say "MIG16_EVIDENCE_RETAINED lock=$LOCK cleanup_rc=$cleanup_rc task_rc=$rc"
  fi
  [ "$rc" -eq 0 ] && [ "$cleanup_rc" -eq 0 ] && exit 0 || exit 1
}
on_exit(){ local rc=$?; finish "$rc"; }

sshb "true" || die "SSH unreachable"
# Acquire lock, then install trap IMMEDIATELY (before manifest write or any mutation).
sshb "mkdir $LOCK 2>/dev/null" || die "lock held or unwritable (zero mutation)"
LOCK_ACQUIRED=1
trap on_exit EXIT
sshb "printf '%s\\n' '$OWNER' '$DB' > $LOCK/manifest" || die "manifest write failed"

# Refuse any pre-existing DB; query failure is NOT absence.
N=$(sql1 "select count(*) from pg_database where datname='$DB'") || die "existence query failed (no mutation)"
[ "$N" = "0" ] || die "target already exists (refusing unowned resource)"

# Run-owned directories on BOTH host and container, before any docker cp.
# Exclusive creation: never adopt an existing directory we would later delete.
sshb "mkdir $REMOTE_DIR 2>/dev/null" || die "host dir already exists (foreign owner)"
HOST_DIR_OWNED=1
sshb "docker exec $CNAME mkdir $C_REMOTE 2>/dev/null" || die "container dir already exists (foreign owner)"
CONT_DIR_OWNED=1
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql w01_mig16_assertions.sql; do
  src="docs/execution/rehearsals/$f"; [ -f "$src" ] || src="supabase/migrations/$f"
  [ -f "$src" ] || die "missing pinned source $f"
  sha256sum "$src" >> "$LOG.sha"
  scp -o BatchMode=yes -o ConnectTimeout=15 "$src" "$HOST:$REMOTE_DIR/$f" >/dev/null || die "upload $f"
  sshb "docker cp $REMOTE_DIR/$f $CNAME:$C_REMOTE/$f >/dev/null" || die "container copy $f"
  LH=$(sha256sum "$src" | cut -d' ' -f1)
  RH=$(sshb "docker exec $CNAME sha256sum $C_REMOTE/$f" | cut -d' ' -f1) || die "remote hash $f"
  [ "$LH" = "$RH" ] || die "remote hash mismatch $f"
done
# Rehearsal transform of foundation only (pg_cron cannot run in a non-postgres DB); record hashes.
# Transform locally in an exclusively owned local directory, then verify copied bytes.
# Effective foundation is produced LOCALLY, uploaded to the owned host dir, then copied into
# the owned container dir. Its hash is asserted, not merely logged.
LOCAL_DIR=$(mktemp -d /tmp/w01-mig16-local.XXXXXX)
SRC=supabase/migrations/20260730000001_foundation.sql
grep -v '^CREATE EXTENSION IF NOT EXISTS pg_cron;' "$SRC" > "$LOCAL_DIR/foundation.effective.sql"
SRC_SHA=$(sha256sum "$SRC" | cut -d' ' -f1)
EXP_SHA=$(sha256sum "$LOCAL_DIR/foundation.effective.sql" | cut -d' ' -f1)
scp -o BatchMode=yes -o ConnectTimeout=15 "$LOCAL_DIR/foundation.effective.sql" "$HOST:$REMOTE_DIR/foundation.effective.sql" >/dev/null || die "effective upload"
sshb "docker cp $REMOTE_DIR/foundation.effective.sql $CNAME:$C_REMOTE/foundation.effective.sql >/dev/null" || die "effective copy"
EFF_SHA=$(sshb "docker exec $CNAME sha256sum $C_REMOTE/foundation.effective.sql" | cut -d' ' -f1) || die "effective hash"
[ "$EFF_SHA" = "$EXP_SHA" ] || die "effective hash mismatch expected=$EXP_SHA actual=$EFF_SHA"
say "PGCRON_TRANSFORM source=$SRC_SHA expected=$EXP_SHA actual=$EFF_SHA"

sql1 "CREATE DATABASE $DB" >/dev/null || die "CREATE failed (ownership ambiguous; no DROP scheduled)"
DB_OWNED=1   # only set AFTER a confirmed successful create
# Self-contained auth bootstrap; verify prerequisites read-only, never mutate shared roles.
sshb "docker exec -i $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1" < <(printf '%s\n' \
  'CREATE EXTENSION IF NOT EXISTS pgcrypto;' 'CREATE SCHEMA IF NOT EXISTS auth;' \
  'CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);' \
  "CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT coalesce(NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid,(current_setting('request.jwt.claims',true)::json->>'sub')::uuid) \$\$;" ) || die "auth bootstrap"
for f in foundation.effective 20260730000002_booking 20260730000003_booking_advanced 20260730000004_platform 20260730000005_pos 20260730000006_membership 20260730000012_payment_webhook_events 20260730000014_payment_settlement_and_claim 20260730000015_prepare_checkout 20260730000016_claim_token_fencing; do
  sshb "docker exec $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1 -f $C_REMOTE/$f.sql" >/dev/null || die "migration $f"
done
say MIG16_SCHEMA_OK
sshb "docker exec $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1 -f $C_REMOTE/w01_mig16_assertions.sql" || die "assertions"
say MIG16_ALL_ASSERTIONS_OK

# Two-session race phase (source-pinned, owned children reaped by the script itself).
RACE=docs/execution/rehearsals/mig16-concurrency/two_session_race.py
RSHA=$(sha256sum "$RACE" | cut -d' ' -f1)
printf '%s  %s\n' "$RSHA" "$RACE" >> "$LOG.sha"
scp -o BatchMode=yes -o ConnectTimeout=15 "$RACE" "$HOST:$REMOTE_DIR/two_session_race.py" >/dev/null || die "race upload"
RRSHA=$(sshb "sha256sum $REMOTE_DIR/two_session_race.py" | cut -d' ' -f1) || die "race hash"
[ "$RRSHA" = "$RSHA" ] || die "race hash mismatch"
IDS=$(sqlDB "select i.user_id||'|'||i.reference_id||'|'||t.id||'|'||i.venue_id||'|'||i.amount::text from public.payment_intents i join public.invoices inv on inv.invoice_number=i.invoice_number join public.pos_transactions t on t.id=inv.pos_transaction_id where i.idempotency_key='PAY-RB2' and exists (select 1 from public.venues v where v.id=i.venue_id and v.slug='m16rem')") || die "race fixture query"
NIDS=$(printf '%s\n' "$IDS" | grep -c '|')
[ "$NIDS" -eq 1 ] || die "race fixture cardinality"
IFS='|' read -r R_USER R_BOOKING R_POS R_VENUE R_AMOUNT <<< "$IDS"
for v in "$R_USER" "$R_BOOKING" "$R_POS" "$R_VENUE"; do
  [[ "$v" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] || die "race fixture malformed UUID"
done
[[ "$R_AMOUNT" =~ ^[0-9]+(\.[0-9]+)?$ ]] || die "race fixture malformed amount"
RACE_RC=0
sshb "python3 $REMOTE_DIR/two_session_race.py --db $DB --run-id $RUN --venue $R_VENUE --user $R_USER --booking $R_BOOKING --pos $R_POS --amount $R_AMOUNT --log $REMOTE_DIR/race-session.log" || RACE_RC=$?
# Persist the driver's bounded stream log locally BEFORE remote dir cleanup (sanitized evidence).
scp -o BatchMode=yes -o ConnectTimeout=15 "$HOST:$REMOTE_DIR/race-session.log" "$LOG.race-stream" >/dev/null 2>&1 || say "MIG16_RACE_STREAM_UNAVAILABLE"
[ "$RACE_RC" -eq 0 ] || die "two-session race rc=$RACE_RC"
say "MIG16_TWO_SESSION_PHASE_OK race_sha=$RSHA rc=$RACE_RC"
