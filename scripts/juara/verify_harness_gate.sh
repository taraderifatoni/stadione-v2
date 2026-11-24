#!/usr/bin/env bash
# W03 correction: prove SAME built artifact gates both routes at runtime.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
PORT=${GATE_PORT:-3106}
BASE="http://127.0.0.1:$PORT"
LOG=docs/juara/rehearsal-logs/w03-gate.log
: > "$LOG"
log(){ printf '%s\n' "$*" | tee -a "$LOG"; }
BUILD_ID=$(cat .next/BUILD_ID)
log "build_id=$BUILD_ID"
fail(){ log "ASSERT_FAIL: $*"; exit 1; }

serve() {
  local flag=$1
  local pid
  pid=$(ss -ltnp 2>/dev/null | grep ":$PORT " | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)
  [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
  pkill -f "next start -p $PORT" >/dev/null 2>&1 || true
  sleep 2
  if [ "$flag" = 1 ]; then JUARA_REVIEW_HARNESS=1 npm run start -- -p "$PORT" >/dev/null 2>&1 &
  else env -u JUARA_REVIEW_HARNESS npm run start -- -p "$PORT" >/dev/null 2>&1 & fi
  for i in $(seq 1 25); do
    c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$BASE/juara/login" || true)
    [ "$c" = 200 ] && return 0; sleep 1
  done
  return 1
}
code(){ curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$BASE$1" -H 'Cookie: sb-preview-auth-token=preview'; }

serve 0 || fail "server did not start with flag off"
for r in /juara/review/shell /juara/preview/boardroom; do
  c=$(code "$r"); log "flag_off route=$r code=$c"; [ "$c" = 404 ] || fail "flag off must 404: $r"
done
serve 1 || fail "server did not start with flag on"
for r in /juara/review/shell /juara/preview/boardroom; do
  c=$(code "$r"); log "flag_on route=$r code=$c"; [ "$c" = 200 ] || fail "flag on must 200: $r"
done
log "SAME_ARTIFACT_GATE_PASS build_id=$BUILD_ID"
