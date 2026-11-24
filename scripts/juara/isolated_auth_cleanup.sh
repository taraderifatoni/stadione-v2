#!/usr/bin/env bash
# Remove ONLY the W02 isolated Auth resources named in the owned manifest.
set -uo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
LOCK=${W02_AUTH_LOCK:-/tmp/w02-auth.lock}
HOST=${JUARA_AUTH_HOST:-root@31.97.49.146}
OWNER=${W02_AUTH_OWNER:-}
LOG=${EV_LOG:-/dev/stdout}
FAILS=0; note_fail(){ echo "CLEANUP_FAIL: $1"; FAILS=$((FAILS+1)); }

# Shared execution lease: safe root, atomic lease, then revalidate owner (TOCTOU-safe).
ssh -o ConnectTimeout=15 "$HOST" "mkdir -p $LOCK" >/dev/null 2>&1 || { echo "CLEANUP_FAIL: lock root"; exit 1; }
if ! ssh -o ConnectTimeout=15 "$HOST" "mkdir $LOCK/exec 2>/dev/null"; then
  echo "CLEANUP_FAIL: execution lease held by another run"; exit 5
fi
LEASE_HELD=1
RELEASE_FAILED=0
release_exec() {
  [ "$LEASE_HELD" -eq 1 ] || return 0
  if ssh -o ConnectTimeout=15 "$HOST" "rmdir $LOCK/exec" >>"$LOG" 2>&1; then
    LEASE_HELD=0; echo "CLEANUP_EXEC_RELEASED"
  else
    RELEASE_FAILED=1; echo "CLEANUP_FAIL: exec lease release failed (manifest retained)"
  fi
}
trap release_exec EXIT

# Strict: ssh failure is NOT absence.
ssh -o ConnectTimeout=15 "$HOST" "test -f $LOCK/manifest"
TST=$?
if [ "$TST" -eq 1 ]; then
  echo "ISOLATED_AUTH_CLEANUP_NOOP manifest_absent"
  exit 0
elif [ "$TST" -ne 0 ]; then
  echo "CLEANUP_FAIL: cannot verify manifest (ssh/status failure rc=$TST)"
  exit 1
fi
MANIFEST=$(ssh -o ConnectTimeout=15 "$HOST" "cat $LOCK/manifest" 2>/dev/null) || {
  echo "CLEANUP_FAIL: manifest read failed"; exit 1; }
if [ -z "$MANIFEST" ]; then echo "CLEANUP_FAIL: empty manifest"; exit 1; fi

OWNED_OWNER=$(printf '%s\n' "$MANIFEST" | sed -n '1p')
OWNED_CONTAINER=$(printf '%s\n' "$MANIFEST" | sed -n '2p')
OWNED_DB=$(printf '%s\n' "$MANIFEST" | sed -n '3p')
OWNED_ROLE=$(printf '%s\n' "$MANIFEST" | sed -n '4p')
if [ "$OWNED_CONTAINER" != "w02-gotrue-test" ] || [ "$OWNED_DB" != "w02_auth_stage" ] || [ "$OWNED_ROLE" != "w02_auth" ]; then
  echo "CLEANUP_REFUSED manifest resources do not match owned W02 Auth manifest"
  exit 2
fi
if [ -z "$OWNER" ] || [ "$OWNER" != "$OWNED_OWNER" ]; then
  echo "CLEANUP_REFUSED owner mismatch (manifest=$OWNED_OWNER requested=${OWNER:-none})"
  exit 2
fi

# Strict enumeration before/after; failures fail closed.
BEFORE=$(ssh -o ConnectTimeout=15 "$HOST" "docker ps -a --format '{{.Names}}'" 2>/dev/null) || { note_fail "docker enumeration failed"; BEFORE=""; }
printf '%s\n' "$BEFORE" | grep -qx "$OWNED_CONTAINER" || note_fail "owned container not in enumeration"

if ! ssh -o ConnectTimeout=15 "$HOST" "docker rm -f $OWNED_CONTAINER" >/dev/null 2>&1; then
  note_fail "docker rm failed"
fi
if ! ssh -o ConnectTimeout=15 "$HOST" "docker exec $DB psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS $OWNED_DB;' -c 'DROP ROLE IF EXISTS $OWNED_ROLE;'" >/dev/null 2>&1; then
  note_fail "SQL drop failed"
fi
AFTER=$(ssh -o ConnectTimeout=15 "$HOST" "docker ps -a --format '{{.Names}}'" 2>/dev/null) || { note_fail "post enumeration failed"; AFTER=""; }
printf '%s\n' "$AFTER" | grep -qx "$OWNED_CONTAINER" && note_fail "container still present"
DBN=$(ssh -o ConnectTimeout=15 "$HOST" "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname='$OWNED_DB'\"" 2>/dev/null) || note_fail "db query failed"
[ "${DBN:-x}" = "0" ] || note_fail "database still present ($DBN)"
ROLEN=$(ssh -o ConnectTimeout=15 "$HOST" "docker exec $DB psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_roles where rolname='$OWNED_ROLE'\"" 2>/dev/null) || note_fail "role query failed"
[ "${ROLEN:-x}" = "0" ] || note_fail "role still present ($ROLEN)"

if [ "$FAILS" -eq 0 ]; then
  # Release our lease FIRST; only then remove ownership evidence.
  release_exec
  if [ "$RELEASE_FAILED" -eq 1 ]; then
    note_fail "cannot remove manifest while lease is held"
  else
    if ssh -o ConnectTimeout=15 "$HOST" "rm -f $LOCK/manifest && rmdir $LOCK" >/dev/null 2>&1; then
      echo "CLEANUP_OWNERSHIP_RELEASED"
    else
      # Keep a tombstone so retry can recover ownership state.
      ssh -o ConnectTimeout=15 "$HOST" "printf 'released\n' > $LOCK/manifest.released" >/dev/null 2>&1 || true
      note_fail "manifest release failed; tombstone retained"
    fi
  fi
fi
if [ "$FAILS" -eq 0 ]; then echo "ISOLATED_AUTH_CLEANUP_OK owner=$OWNER db=$OWNED_DB role=$OWNED_ROLE container=$OWNED_CONTAINER"; exit 0; fi
echo "CLEANUP_ERRORS=$FAILS marker_retained=$LOCK/manifest"; exit 1
