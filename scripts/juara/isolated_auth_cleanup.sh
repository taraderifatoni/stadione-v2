#!/usr/bin/env bash
# Remove ONLY the W02 isolated Auth resources named in the owned manifest.
# Persistent lock root; state transition (active -> released) under exclusive lease; release LAST.
set -uo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
LOCK=${W02_AUTH_LOCK:-/tmp/w02-auth.lock}
HOST=${JUARA_AUTH_HOST:-root@31.97.49.146}
OWNER=${W02_AUTH_OWNER:-}
LOG=${EV_LOG:-/dev/stdout}
FAILS=0; note_fail(){ echo "CLEANUP_FAIL: $1" | tee -a "$LOG"; FAILS=$((FAILS+1)); }
ssh_cmd(){ ssh -o ConnectTimeout=15 "$HOST" "$1"; }

if ! ssh_cmd "mkdir -p $LOCK"; then echo "CLEANUP_FAIL: lock root" | tee -a "$LOG"; exit 1; fi
if ! ssh_cmd "mkdir $LOCK/exec 2>/dev/null"; then
  echo "CLEANUP_FAIL: execution lease held by another run" | tee -a "$LOG"; exit 5
fi
LEASE_HELD=1
RELEASE_FAILED=0
release_lease() {
  [ "$LEASE_HELD" -eq 1 ] || return 0
  if ssh_cmd "rmdir $LOCK/exec"; then LEASE_HELD=0; echo "CLEANUP_EXEC_RELEASED" | tee -a "$LOG"
  else RELEASE_FAILED=1; note_fail "exec lease release failed"; fi
}
trap release_lease EXIT

MANIFEST=$(ssh_cmd "cat $LOCK/manifest 2>/dev/null" 2>/dev/null)
MST=$?
if [ "$MST" -ne 0 ]; then note_fail "manifest read/status failure ($MST)"; exit 1; fi
LINES=$(printf '%s\n' "$MANIFEST" | grep -c .)
if [ "$LINES" -ne 5 ]; then note_fail "manifest must contain exactly 5 fields (got $LINES)"; exit 2; fi
OWNED_OWNER=$(printf '%s\n' "$MANIFEST" | sed -n '1p')
OWNED_CONTAINER=$(printf '%s\n' "$MANIFEST" | sed -n '2p')
OWNED_DB=$(printf '%s\n' "$MANIFEST" | sed -n '3p')
OWNED_ROLE=$(printf '%s\n' "$MANIFEST" | sed -n '4p')
STATE=$(printf '%s\n' "$MANIFEST" | sed -n '5p')

# Full manifest validation, not just owner line.
if [ "$OWNED_CONTAINER" != "w02-gotrue-test" ] || [ "$OWNED_DB" != "w02_auth_stage" ] || [ "$OWNED_ROLE" != "w02_auth" ]; then
  note_fail "manifest resource triple invalid"; exit 2
fi
if [ -z "$OWNER" ]; then note_fail "W02_AUTH_OWNER is required"; exit 2; fi
if [ "$OWNER" != "$OWNED_OWNER" ]; then note_fail "owner mismatch"; exit 2; fi

# Already released: verify actual absence again under the lease (no silent zero-resource no-op).
if [ "$STATE" = "released" ]; then
  ok=1
  ALL=$(ssh_cmd "docker ps -a --format '{{.Names}}'" 2>/dev/null) || ok=0
  [ "$ok" -eq 1 ] || note_fail "docker enumeration failed"
  printf '%s\n' "$ALL" | grep -qx "$OWNED_CONTAINER" && note_fail "owned container still present"
  DBN=$(ssh_cmd "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname='$OWNED_DB'\"" 2>/dev/null) || note_fail "db query failed"
  [ "${DBN:-x}" = "0" ] || note_fail "database still present"
  ROLEN=$(ssh_cmd "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_roles where rolname='$OWNED_ROLE'\"" 2>/dev/null) || note_fail "role query failed"
  [ "${ROLEN:-x}" = "0" ] || note_fail "role still present"
  if [ "$FAILS" -eq 0 ]; then
    release_lease
    if [ "$RELEASE_FAILED" -eq 1 ]; then echo "CLEANUP_ERRORS=1 release_failed" | tee -a "$LOG"; exit 1; fi
    echo "ISOLATED_AUTH_CLEANUP_ALREADY_VERIFIED" | tee -a "$LOG"; exit 0
  fi
  echo "CLEANUP_ERRORS=$FAILS" | tee -a "$LOG"; exit 1
fi
if [ "$STATE" != "active" ]; then note_fail "unknown manifest state: ${STATE:-none}"; exit 2; fi

BEFORE=$(ssh_cmd "docker ps -a --format '{{.Names}}'" 2>/dev/null) || note_fail "docker enumeration failed"
printf '%s\n' "$BEFORE" | grep -qx "$OWNED_CONTAINER" || note_fail "owned container missing from enumeration"
ssh_cmd "docker rm -f $OWNED_CONTAINER" >/dev/null 2>&1 || note_fail "docker rm failed"
ssh_cmd "docker exec $DB psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS $OWNED_DB;' -c 'DROP ROLE IF EXISTS $OWNED_ROLE;'" >/dev/null 2>&1 || note_fail "SQL drop failed"
AFTER=$(ssh_cmd "docker ps -a --format '{{.Names}}'" 2>/dev/null) || note_fail "post enumeration failed"
printf '%s\n' "$AFTER" | grep -qx "$OWNED_CONTAINER" && note_fail "container still present"
DBN=$(ssh_cmd "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname='$OWNED_DB'\"" 2>/dev/null) || note_fail "db query failed"
[ "${DBN:-x}" = "0" ] || note_fail "database still present ($DBN)"
ROLEN=$(ssh_cmd "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_roles where rolname='$OWNED_ROLE'\"" 2>/dev/null) || note_fail "role query failed"
[ "${ROLEN:-x}" = "0" ] || note_fail "role still present ($ROLEN)"

if [ "$FAILS" -eq 0 ]; then
  # Atomically mark verified under the lease; preserve full owner + resource identity.
  if ssh_cmd "printf '%s\\n' '$OWNED_OWNER' '$OWNED_CONTAINER' '$OWNED_DB' '$OWNED_ROLE' 'released' > $LOCK/manifest"; then
    echo "CLEANUP_MARKED_RELEASED owner=$OWNED_OWNER" | tee -a "$LOG"
  else note_fail "release manifest write failed"; fi
fi
release_lease
RELEASE_FAILED=${RELEASE_FAILED:-0}
[ "$RELEASE_FAILED" -eq 1 ] && FAILS=$((FAILS+1))
if [ "$FAILS" -eq 0 ]; then echo "ISOLATED_AUTH_CLEANUP_OK owner=$OWNED_OWNER" | tee -a "$LOG"; exit 0; fi
echo "CLEANUP_ERRORS=$FAILS marker_retained=$LOCK/manifest" | tee -a "$LOG"; exit 1
