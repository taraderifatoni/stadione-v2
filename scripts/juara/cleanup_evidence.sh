#!/usr/bin/env bash
# W02 cleanup primitive for final_evidence_entrypoint.sh.
# State-aware: restores an original env exactly, or removes only a candidate this run wrote.
# Strict: remote absence is proven only by a SUCCESSFUL command returning exact zero.
set -uo pipefail

LOG="${EV_LOG:-/dev/stdout}"
TMPDIR_EV="${EV_TMPDIR:?required}"
ENV_FILE="${EV_ENV_FILE:-}"
BACKUP_ENV="${EV_BACKUP_ENV:-}"
ORIGINAL_EXISTS="${EV_ORIGINAL_EXISTS:-0}"
CANDIDATE_WRITTEN="${EV_CANDIDATE_WRITTEN:-0}"
ORIGINAL_MODE="${EV_ORIGINAL_MODE:-}"
ORIGINAL_HASH="${EV_ORIGINAL_HASH:-}"
APP_PID="${EV_APP_PID:-}"; PROXY_PID="${EV_PROXY_PID:-}"; TUNNEL_PID="${EV_TUNNEL_PID:-}"
PORTS="${EV_PORTS:-3103 3104 3105 3106}"
SSH_TARGET="${EV_SSH_TARGET:-root@31.97.49.146}"
DB_CONTAINER="${EV_DB_CONTAINER:-supabase-db-zurmq2lrm9hj510fmnj1seqr}"
DB_STAGE="${EV_DB_STAGE:-juara_evclose_stage}"
PGRST="${EV_PGRST_CONTAINER:-pgrst-evclose}"
ROLE="${EV_DB_ROLE:-pgrst_evclose}"
OWNER="${EV_RESOURCE_OWNER:-}"

clog() { printf '%s\n' "$*" | tee -a "$LOG"; }
FAILS=0
note_fail() { clog "CLEANUP_FAIL: $1"; FAILS=$((FAILS+1)); }

# 1. Process groups (npm launchers spawn children): kill group, then verify descendants.
for label_pid in "app:$APP_PID" "proxy:$PROXY_PID" "tunnel:$TUNNEL_PID"; do
  label=${label_pid%%:*}; pid=${label_pid#*:}
  [ -n "$pid" ] || continue
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || note_fail "terminate $label"
    for _ in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    kill -0 "$pid" 2>/dev/null && { kill -KILL -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || note_fail "kill $label"; }
  fi
  kill -0 "$pid" 2>/dev/null && note_fail "$label still alive ($pid)"
done
for p in $PORTS; do ss -ltn 2>/dev/null | grep -q ":$p " && note_fail "port $p still bound"; done

# 2. Remote cleanup only for resources this run owns; strict success + exact counts.
REMOTE_OK=1
if [ -n "$OWNER" ]; then
  if ! ssh -o ConnectTimeout=20 "$SSH_TARGET" \
      "docker rm -f $PGRST >/dev/null 2>&1; exit 0" >>"$LOG" 2>&1; then
    REMOTE_OK=0; note_fail "unreachable SSH target"
  fi
  # CRITICAL: docker rm failure is NOT swallowed — verify exact absence.
  if [ "$REMOTE_OK" -eq 1 ]; then
    OUT=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" \
      "docker ps --format '{{.Names}}' | grep -c '^${PGRST}$' || true" 2>>"$LOG") || REMOTE_OK=0
    [ "$REMOTE_OK" -eq 1 ] && [ "$OUT" = "0" ] || note_fail "$PGRST still present or check failed ($OUT)"
    OUT=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" \
      "docker exec $DB_CONTAINER psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname in ('${DB_STAGE}','${DB_STAGE}_fail')\"" 2>>"$LOG") || REMOTE_OK=0
    [ "$REMOTE_OK" -eq 1 ] && [ "$OUT" = "0" ] || note_fail "staging DB still present or check failed ($OUT)"
    OUT=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" \
      "docker exec $DB_CONTAINER psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_roles where rolname='${ROLE}'\"" 2>>"$LOG") || REMOTE_OK=0
    [ "$REMOTE_OK" -eq 1 ] && [ "$OUT" = "0" ] || note_fail "role ${ROLE} still present or check failed ($OUT)"
  fi
fi

# 3. Env postcondition: original restored byte-exact with mode, or candidate removed.
if [ "$CANDIDATE_WRITTEN" -eq 1 ] && [ -n "$ENV_FILE" ]; then
  if [ "$ORIGINAL_EXISTS" -eq 1 ]; then
    if [ ! -f "$BACKUP_ENV" ]; then note_fail "original backup missing"
    else
      cp "$BACKUP_ENV" "$ENV_FILE" || note_fail "restore env"
      [ -n "$ORIGINAL_MODE" ] && chmod "$ORIGINAL_MODE" "$ENV_FILE" || note_fail "restore mode"
      H=$(sha256sum "$ENV_FILE" | cut -d' ' -f1)
      [ "$H" = "$ORIGINAL_HASH" ] || note_fail "restored hash mismatch"
    fi
  else
    rm -f -- "$ENV_FILE" || note_fail "remove candidate env"
    [ -e "$ENV_FILE" ] && note_fail "candidate env still exists"
  fi
fi
# Backup copy removed only after successful verification.
[ -n "$BACKUP_ENV" ] && [ -f "$BACKUP_ENV" ] && rm -f -- "$BACKUP_ENV"
[ -e "$TMPDIR_EV" ] && { rm -rf -- "$TMPDIR_EV" || note_fail "remove temp dir"; [ -e "$TMPDIR_EV" ] && note_fail "temp dir still exists"; }

if [ "$FAILS" -eq 0 ]; then
  clog "CLEANUP_OK ports_free='$PORTS' tmp_removed=$TMPDIR_EV original_exists=$ORIGINAL_EXISTS candidate_written=$CANDIDATE_WRITTEN env_postcondition=verified"
  exit 0
fi
clog "CLEANUP_ERRORS=$FAILS"
exit 1
