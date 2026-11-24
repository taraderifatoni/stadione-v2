#!/usr/bin/env bash
# W02 cleanup primitive for final_evidence_entrypoint.sh.
# Verifies process/port/DB/role/temp/env cleanup on success AND injected failure.
# No `|| true` on critical steps: any failure is reported and exits nonzero.
set -uo pipefail

LOG="${EV_LOG:-/dev/stdout}"
TMPDIR_EV="${EV_TMPDIR:?required}"
BACKUP_ENV="${EV_BACKUP_ENV:-}"
ENV_FILE="${EV_ENV_FILE:-}"
APP_PID="${EV_APP_PID:-}"
PROXY_PID="${EV_PROXY_PID:-}"
TUNNEL_PID="${EV_TUNNEL_PID:-}"
PORTS="${EV_PORTS:-3103 3104 3105 3106}"
DB_HOST="${EV_DB_HOST:-root@31.97.49.146}"
DB_CONTAINER="${EV_DB_CONTAINER:-supabase-db-zurmq2lrm9hj510fmnj1seqr}"
DB_STAGE="${EV_DB_STAGE:-juara_evclose_stage}"
PGRST="${EV_PGRST_CONTAINER:-pgrst-evclose}"
ROLE="${EV_DB_ROLE:-pgrst_evclose}"

clog() { printf '%s\n' "$*" | tee -a "$LOG"; }
FAILS=0
note_fail() { clog "CLEANUP_FAIL: $1"; FAILS=$((FAILS+1)); }

# 1. Processes — kill tracked PIDs only; verify they are gone.
for label_pid in "app:$APP_PID" "proxy:$PROXY_PID" "tunnel:$TUNNEL_PID"; do
  label=${label_pid%%:*}; pid=${label_pid#*:}
  [ -n "$pid" ] || continue
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || note_fail "kill $label ($pid)"
    for _ in 1 2 3 4 5; do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    if kill -0 "$pid" 2>/dev/null; then kill -9 "$pid" 2>/dev/null || note_fail "kill -9 $label ($pid)"; fi
  fi
  kill -0 "$pid" 2>/dev/null && note_fail "$label still running ($pid)"
done

# 2. Ports must be free.
for p in $PORTS; do
  if ss -ltn 2>/dev/null | grep -q ":$p "; then note_fail "port $p still bound"; fi
done

# 3. Staging DB / PostgREST / role removed (never production objects).
if ! ssh -o ConnectTimeout=20 "$DB_HOST" "docker rm -f $PGRST >/dev/null 2>&1 || true
  docker exec $DB_CONTAINER psql -U postgres -d postgres -q -c 'DROP DATABASE IF EXISTS ${DB_STAGE}_fail;' -c 'DROP DATABASE IF EXISTS $DB_STAGE;' -c 'DROP ROLE IF EXISTS $ROLE;'" >>"$LOG" 2>&1; then
  note_fail "remote staging cleanup ssh failed"
fi
if ssh -o ConnectTimeout=20 "$DB_HOST" "docker ps --format '{{.Names}}' | grep -q '^$PGRST$'" 2>/dev/null; then
  note_fail "$PGRST still running"
fi
if ssh -o ConnectTimeout=20 "$DB_HOST" "docker exec $DB_CONTAINER psql -U postgres -d postgres -tA -q -c \"select count(*) from pg_database where datname in ('$DB_STAGE','${DB_STAGE}_fail')\"" 2>/dev/null | grep -qv '^0$'; then
  note_fail "staging database still present"
fi

# 4. Env restoration: backup restored, temp secret copies removed.
if [ -n "$BACKUP_ENV" ] && [ -f "$BACKUP_ENV" ]; then
  if [ -n "$ENV_FILE" ]; then
    cp "$BACKUP_ENV" "$ENV_FILE" || note_fail "restore env from backup"
  fi
elif [ -n "$ENV_FILE" ] && [ ! -f "$ENV_FILE" ]; then
  note_fail "env backup missing and env file absent"
fi
for f in "$TMPDIR_EV"; do
  if [ -e "$f" ]; then
    rm -rf -- "$f" || note_fail "remove temp dir $f"
  fi
done
[ -e "$TMPDIR_EV" ] && note_fail "temp dir still exists"

if [ "$FAILS" -eq 0 ]; then
  clog "CLEANUP_OK ports_free='$PORTS' tmp_removed=$TMPDIR_EV env_restored=${BACKUP_ENV:-n/a}"
  exit 0
fi
clog "CLEANUP_ERRORS=$FAILS"
exit 1
