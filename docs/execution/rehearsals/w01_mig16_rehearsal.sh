#!/usr/bin/env bash
# W01 MIG16 owned, unique, self-contained rehearsal on a disposable DB. Never touches production DB.
set -euo pipefail
HOST=${W01_DB_HOST:-root@31.97.49.146}
CNAME=supabase-db-zurmq2lrm9hj510fmnj1seqr
RUN=${W01_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
OWNER="w01-mig16-${RUN}"
DB="w01_mig16_${RUN//-/}"      # unique per run; digits/letters only
DB=${DB:0:60}
LOCK="/tmp/w01-mig16-${OWNER}.lock"
REMOTE_DIR="/tmp/w01-mig16-${OWNER}"
LOG="docs/execution/rehearsals/w01_mig16_${RUN}.log"
: > "$LOG"
say(){ printf '%s\n' "$*" | tee -a "$LOG"; }
die(){ say "MIG16_FAIL $*"; exit 1; }

# 1. Local guard: only allowlisted run-derived names may ever be dropped/created.
[[ "$DB" =~ ^w01_mig16_[0-9A-Za-z]+$ ]] || die "unsafe DB name"
[[ "$OWNER" =~ ^w01-mig16-[0-9A-Za-z-]+$ ]] || die "unsafe owner"
[[ -z "${W01_STAGE:-}" ]] || die "W01_STAGE override is refused (no fixed/shared targets)"

sshb(){ ssh -o BatchMode=yes -o ConnectTimeout=8 "$HOST" "$1"; }
sshb "true" || die "SSH unreachable rc=$?"

# 2. Exclusive owner lock BEFORE any remote mutation.
if ! sshb "mkdir $LOCK 2>/dev/null"; then die "lock held or unwritable (no mutation performed)"; fi
sshb "printf '%s\\n' '$OWNER' '$DB' > $LOCK/manifest" || die "manifest write failed"
CLEANED=0
cleanup(){
  local rc=$?; trap - EXIT
  if [ "$CLEANED" -eq 0 ]; then
    sshb "docker exec $CNAME psql -U postgres -d postgres -q -c 'DROP DATABASE IF EXISTS $DB;'" >/dev/null 2>&1 || rc=1
    sshb "rm -rf $REMOTE_DIR" >/dev/null 2>&1 || rc=1
    sshb "rm -f $LOCK/manifest && rmdir $LOCK" >/dev/null 2>&1 || rc=1
    N=$(sshb "docker exec $CNAME psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname='$DB'\"" 2>/dev/null) || rc=1
    [ "$N" = "0" ] || rc=1
    CLEANED=1
  fi
  [ "$rc" -eq 0 ] && say "MIG16_CLEANUP_OK" || say "MIG16_CLEANUP_FAIL rc=$rc (evidence retained)"
  exit "$rc"
}
trap cleanup EXIT

# 3. Refuse pre-existing/unowned DB; bootstrap a self-contained fixture.
EXISTS=$(sshb "docker exec $CNAME psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname='$DB'\"" 2>/dev/null) || die "existence query failed"
[ "$EXISTS" = "0" ] || die "target already exists (refusing unowned resource)"
sshb "mkdir -p $REMOTE_DIR" || die "remote dir"
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql w01_mig16_assertions.sql; do
  src="docs/execution/rehearsals/$f"
  [ -f "$src" ] || src="supabase/migrations/$f"
  [ -f "$src" ] || die "missing pinned source $f"
  sha256sum "$src" >> "$LOG.sha"
  scp -o BatchMode=yes -o ConnectTimeout=15 "$src" "$HOST:$REMOTE_DIR/$f" >/dev/null || die "upload $f"
done
sshb "docker exec $CNAME psql -U postgres -d postgres -q -c 'CREATE DATABASE $DB;'" || die "create DB"
# Self-contained auth bootstrap (pg_cron is intentionally NOT applied to a non-postgres DB).
sshb "docker exec -i $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1" < <(printf '%s\n' \
  'CREATE EXTENSION IF NOT EXISTS pgcrypto;' 'CREATE SCHEMA IF NOT EXISTS auth;' \
  'CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);' \
  "CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT coalesce(NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid,(current_setting('request.jwt.claims',true)::json->>'sub')::uuid) \$\$;" ) || die "auth bootstrap"
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql; do
  sshb "docker cp $REMOTE_DIR/$f $CNAME:$REMOTE_DIR/$f >/dev/null"
  sshb "docker exec $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1 -f $REMOTE_DIR/$f" >/dev/null || die "migration $f"
done
say MIG16_SCHEMA_OK
sshb "docker cp $REMOTE_DIR/w01_mig16_assertions.sql $CNAME:$REMOTE_DIR/a.sql >/dev/null"
sshb "docker exec $CNAME psql -U postgres -d $DB -q -v ON_ERROR_STOP=1 -f $REMOTE_DIR/a.sql" || die "assertions"
say MIG16_ALL_ASSERTIONS_OK
# Scope notes: serial state fixture; no concurrent two-connection race, no service_role SET ROLE
# execution, no rollback rehearsal yet. These remain separate open proof items.
