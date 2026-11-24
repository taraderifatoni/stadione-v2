#!/usr/bin/env bash
# W02 cleanup primitive (strict lifecycle state machine).
set -uo pipefail
LOG="${EV_LOG:-/dev/stdout}"; TMPDIR_EV="${EV_TMPDIR:?required}"
ENV_FILE="${EV_ENV_FILE:-}"; BACKUP_ENV="${EV_BACKUP_ENV:-}"
ORIGINAL_EXISTS="${EV_ORIGINAL_EXISTS:-0}"; CANDIDATE_WRITTEN="${EV_CANDIDATE_WRITTEN:-0}"
ORIGINAL_MODE="${EV_ORIGINAL_MODE:-}"; ORIGINAL_HASH="${EV_ORIGINAL_HASH:-}"
APP_PGID="${EV_APP_PGID:-}"; PROXY_PGID="${EV_PROXY_PGID:-}"; TUNNEL_PGID="${EV_TUNNEL_PGID:-}"
PORTS="${EV_PORTS:-3103 3104 3105 3106}"
SSH_TARGET="${EV_SSH_TARGET:-root@31.97.49.146}"
DB_CONTAINER="${EV_DB_CONTAINER:-supabase-db-zurmq2lrm9hj510fmnj1seqr}"
DB_STAGE="${EV_DB_STAGE:-juara_evclose_stage}"; DB_ROLE="${EV_DB_ROLE:-pgrst_evclose}"
PGRST="${EV_PGRST_CONTAINER:-pgrst-evclose}"; OWNER="${EV_RESOURCE_OWNER:-}"
OWNER_MARKER="${EV_OWNER_MARKER:-/tmp/w02-owner-${OWNER}}"
LOCK_DIR="${EV_LOCK_DIR:-}"
LOCK_ACQUIRED="${EV_LOCK_ACQUIRED:-0}"
clog() { printf '%s\n' "$*" | tee -a "$LOG"; }
FAILS=0; note_fail() { clog "CLEANUP_FAIL: $1"; FAILS=$((FAILS+1)); }

# Process groups created with setsid: PGID == recorded launcher PID.
for item in "app:$APP_PGID" "proxy:$PROXY_PGID" "tunnel:$TUNNEL_PGID"; do
  label=${item%%:*}; pgid=${item#*:}; [ -n "$pgid" ] || continue
  if kill -0 -- "-$pgid" 2>/dev/null; then
    kill -TERM -- "-$pgid" 2>/dev/null || note_fail "term group $label"
    for _ in $(seq 1 10); do kill -0 -- "-$pgid" 2>/dev/null || break; sleep 0.2; done
    kill -0 -- "-$pgid" 2>/dev/null && { kill -KILL -- "-$pgid" 2>/dev/null || note_fail "kill group $label"; }
  fi
  kill -0 -- "-$pgid" 2>/dev/null && note_fail "$label group still alive"
done
# ss failure is NOT a clean port state.
if ss -ltn >"$TMPDIR_EV/ss.out" 2>"$TMPDIR_EV/ss.err"; then
  for p in $PORTS; do grep -q ":$p " "$TMPDIR_EV/ss.out" && note_fail "port $p still bound"; done
else note_fail "port check command failed: $(cat "$TMPDIR_EV/ss.err" 2>/dev/null)"; fi

# Remote: ownership marker, then guarded real drops, then strict absence proofs.
if [ -n "$OWNER" ] && [ "$LOCK_ACQUIRED" = 1 ]; then
  if ! ssh -o ConnectTimeout=20 "$SSH_TARGET" "test -f $OWNER_MARKER" >>"$LOG" 2>&1; then
    note_fail "ownership marker missing; refusing to clean remote resources"
  else
    if ! ssh -o ConnectTimeout=20 "$SSH_TARGET" "docker rm -f $PGRST" >>"$LOG" 2>&1; then
      # not-found is acceptable only when enumeration proves no such container.
      ALL=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" "docker ps -a --format '{{.Names}}'" 2>>"$LOG") || note_fail "docker enumeration failed"
      printf '%s\n' "$ALL" | grep -qx "$PGRST" && note_fail "container still present after rm"
    fi
    ALL=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" "docker ps -a --format '{{.Names}}'" 2>>"$LOG") || note_fail "docker enumeration failed"
    printf '%s\n' "$ALL" | grep -qx "$PGRST" && note_fail "container $PGRST still present"
    if ! ssh -o ConnectTimeout=20 "$SSH_TARGET" \
        "docker exec $DB_CONTAINER psql -U postgres -d postgres -q -c 'DROP DATABASE IF EXISTS ${DB_STAGE}_fail;' -c 'DROP DATABASE IF EXISTS $DB_STAGE;' -c 'DROP ROLE IF EXISTS $DB_ROLE;'" >>"$LOG" 2>&1; then
      note_fail "remote DROP failed"
    fi
    for spec in "pg_database:datname in ('${DB_STAGE}','${DB_STAGE}_fail')" "pg_roles:rolname='${DB_ROLE}'"; do
      tbl=${spec%%:*}; cond=${spec#*:}
      OUT=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" \
        "docker exec $DB_CONTAINER psql -U postgres -d postgres -tA -q -c \"select count(*) from $tbl where $cond\"" 2>>"$LOG") || note_fail "absence query failed ($tbl)"
      [ "${OUT:-x}" = "0" ] || note_fail "$tbl count=$OUT"
    done
  fi
fi

# Env: mark candidate BEFORE mutation (done by entrypoint). Restore or remove; never destroy backup on failure.
if [ "$CANDIDATE_WRITTEN" -eq 1 ] && [ -n "$ENV_FILE" ]; then
  if [ "$ORIGINAL_EXISTS" -eq 1 ]; then
    if [ ! -f "$BACKUP_ENV" ]; then note_fail "original backup missing"
    else
      cp "$BACKUP_ENV" "$ENV_FILE" || note_fail "restore env"
      [ -n "$ORIGINAL_MODE" ] && chmod "$ORIGINAL_MODE" "$ENV_FILE" || note_fail "restore mode"
      H=$(sha256sum "$ENV_FILE" | cut -d' ' -f1)
      if [ "$H" != "$ORIGINAL_HASH" ]; then
        note_fail "restored hash mismatch; backup preserved at $BACKUP_ENV"
      fi
    fi
  else
    rm -f -- "$ENV_FILE" || note_fail "remove candidate env"
    [ -e "$ENV_FILE" ] && note_fail "candidate env still exists"
  fi
fi
if [ "$FAILS" -eq 0 ]; then
  [ -n "$BACKUP_ENV" ] && [ -f "$BACKUP_ENV" ] && rm -f -- "$BACKUP_ENV"
  [ -e "$TMPDIR_EV" ] && { rm -rf -- "$TMPDIR_EV" || note_fail "remove temp dir"; [ -e "$TMPDIR_EV" ] && note_fail "temp dir still exists"; }
fi
if [ "$FAILS" -eq 0 ]; then
  if [ -n "$OWNER" ] && [ "$LOCK_ACQUIRED" = 1 ]; then
    ssh -o ConnectTimeout=20 "$SSH_TARGET" "rm -f $OWNER_MARKER; [ -n '$LOCK_DIR' ] && rmdir $LOCK_DIR 2>/dev/null || true" >>"$LOG" 2>&1 || note_fail "release lock after verification"
  fi
fi
if [ "$FAILS" -eq 0 ]; then
  clog "CLEANUP_OK original_exists=$ORIGINAL_EXISTS candidate_written=$CANDIDATE_WRITTEN env_postcondition=verified"
  exit 0
fi
clog "CLEANUP_ERRORS=$FAILS; backup preserved=${BACKUP_ENV:-n/a}"
exit 1
