#!/usr/bin/env bash
# Real-process EXIT-status regressions for the owned tunnel wrapper (stub ssh/ss, no VPS).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
BIN=$(mktemp -d /tmp/w02-wrap-stub.XXXXXX); ST=$(mktemp -d /tmp/w02-wrap-state.XXXXXX)
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
exec sleep 20
STUB
cat > "$BIN/ss" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
chmod +x "$BIN/ssh" "$BIN/ss"
export PATH="$BIN:$PATH"
# Owned cleanup only: every PID comes from this run's manifests; never broad-match by name.
OWNED_PIDS=""
cleanup_tests(){
  local rc=$?
  trap - EXIT
  for pid in $OWNED_PIDS; do
    kill -0 "$pid" 2>/dev/null && kill "$pid" 2>/dev/null || true
  done
  for pid in $OWNED_PIDS; do
    for _ in $(seq 1 10); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
    kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
  done
  rm -rf -- "$BIN" "$ST" 2>/dev/null || true
  exit "$rc"
}
trap cleanup_tests EXIT
# Sentinel is an unrelated process that MUST survive our cleanup.
sleep 30 & SENTINEL=$!
OWNED_PIDS="$SENTINEL"   # cleaned by our trap, not by name matching
CASE_PIDS=""
PASS=0; FAIL=0
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }

run_case(){ # $1=cleanup_mode(success|fail) $2=task_mode(success|fail)
  local cleanup_mode=$1 task_mode=$2
  bash -c '
    source "$1/scripts/juara/lib/tunnels.sh"
    CLEANUP_MODE="$2" TASK_MODE="$3" MANIFEST_PATH="$4"
    if [ "$CLEANUP_MODE" = fail ]; then
      tunnel_cleanup(){ return 1; }
    fi
    tunnel_init owner "$MANIFEST_PATH"
    tunnel_acquire stub /tmp/wraplog "45995:127.0.0.1:1"
    if [ "$TASK_MODE" = fail ]; then
      echo TENANT_CHECK_FAIL
      exit 7
    fi
    echo TENANT_CHECK_OK
  ' _ "$ROOT" "$cleanup_mode" "$task_mode" "$ST/m-$cleanup_mode-$task_mode" >"$ST/out-$cleanup_mode-$task_mode" 2>&1
  echo $?
}

rc=$(run_case success success)
check "both success -> exit0" '[ "$rc" -eq 0 ]'
check "both success -> WRAPPER_OK" 'grep -q WRAPPER_OK "$ST/out-success-success"'
rc=$(run_case fail success)
check "task ok + cleanup fail -> nonzero" '[ "$rc" -ne 0 ]'
check "cleanup fail -> WRAPPER_FAIL" 'grep -q "WRAPPER_FAIL original=0 cleanup=1" "$ST/out-fail-success"'
rc=$(run_case success fail)
check "task fail + cleanup ok -> original nonzero preserved" '[ "$rc" -eq 7 ]'
check "original fail receipt" 'grep -q "WRAPPER_FAIL original=7 cleanup=0" "$ST/out-success-fail"'
# Register only manifest-owned children from the cases above.
for mf in "$ST"/m-*; do
  [ -f "$mf" ] || continue
  pid=$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' "$mf" | head -1)
  [ -n "$pid" ] && CASE_PIDS="$CASE_PIDS $pid"
done
check "unrelated sentinel survives" 'kill -0 "$SENTINEL" 2>/dev/null'
# terminate only OUR case children, then reap before asserting absence
for pid in $CASE_PIDS; do kill -0 "$pid" 2>/dev/null && kill "$pid" 2>/dev/null || true; done
sleep 0.5
for pid in $CASE_PIDS; do kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true; done
for pid in $CASE_PIDS; do check "case pid terminated" '! kill -0 "$pid" 2>/dev/null'; done
printf 'WRAPPER_EXIT_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
