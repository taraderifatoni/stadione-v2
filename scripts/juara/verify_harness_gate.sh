#!/usr/bin/env bash
# W03 safe gate proof: own loopback processes only, non-destructive to port occupants.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
PORT=${GATE_PORT:-3107}
BASE="http://127.0.0.1:$PORT"
RUN=$(date -u +%Y%m%dT%H%M%SZ)-$$
LOG="docs/juara/rehearsal-logs/w03-gate-$RUN.log"
: > "$LOG"
log(){ printf '%s\n' "$*" | tee -a "$LOG"; }
fail(){ log "ASSERT_FAIL: $*"; exit 1; }

# Fail if the chosen port is occupied; never kill or signal an occupant.
if ss -ltn 2>/dev/null | grep -q ":$PORT "; then
  fail "port $PORT already occupied; choose GATE_PORT (refusing to touch occupant)"
fi
BUILD_ID=$(cat .next/BUILD_ID)
log "build_id=$BUILD_ID port=$PORT bind=127.0.0.1 run=$RUN"

OWNED_PIDS=()
cleanup_owned(){
  local rc=$?
  for pid in "${OWNED_PIDS[@]:-}"; do
    [ -n "$pid" ] || continue
    if kill -0 "$pid" 2>/dev/null; then kill -TERM "$pid" 2>/dev/null || true; fi
  done
  for pid in "${OWNED_PIDS[@]:-}"; do
    [ -n "$pid" ] || continue
    for _ in $(seq 1 10); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    kill -0 "$pid" 2>/dev/null && kill -KILL "$pid" 2>/dev/null || true
  done
  log "OWNED_PROCESSES_STOPPED pids=${OWNED_PIDS[*]:-none}"
  exit "$rc"
}
trap cleanup_owned EXIT

serve() {
  local flag=$1
  if [ "$flag" = 1 ]; then JUARA_REVIEW_HARNESS=1 node node_modules/next/dist/bin/next start -p "$PORT" --hostname 127.0.0.1 >"$LOG.$flag" 2>&1 &
  else env -u JUARA_REVIEW_HARNESS node node_modules/next/dist/bin/next start -p "$PORT" --hostname 127.0.0.1 >"$LOG.$flag" 2>&1 & fi
  local pid=$!
  OWNED_PIDS+=("$pid")
  for i in $(seq 1 25); do
    kill -0 "$pid" 2>/dev/null || fail "owned server exited early (flag=$flag)"
    c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$BASE/juara/login" || true)
    [ "$c" = 200 ] && { log "owned_pid=$pid flag=$flag"; return 0; }
    sleep 1
  done
  fail "owned server did not bind (flag=$flag)"
}
code(){ curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$BASE$1" -H 'Cookie: sb-preview-auth-token=preview'; }

serve 0
for r in /juara/review/shell /juara/preview/boardroom; do
  c=$(code "$r"); log "flag_off route=$r code=$c"; [ "$c" = 404 ] || fail "flag off must 404: $r"
done
# stop only the owned flag-off process before starting flag-on
pid=${OWNED_PIDS[0]}; kill -TERM "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
OWNED_PIDS=()
serve 1
for r in /juara/review/shell /juara/preview/boardroom; do
  c=$(code "$r"); log "flag_on route=$r code=$c"; [ "$c" = 200 ] || fail "flag on must 200: $r"
done
[ "$(cat .next/BUILD_ID)" = "$BUILD_ID" ] || fail "build identity changed during proof"
log "SAME_ARTIFACT_GATE_PASS build_id=$BUILD_ID"
