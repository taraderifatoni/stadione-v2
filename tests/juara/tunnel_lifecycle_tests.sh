#!/usr/bin/env bash
# Deterministic owned-tunnel lifecycle tests (stub ssh/ss; no VPS, no real ports).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/scripts/juara/lib/tunnels.sh"
BIN=$(mktemp -d /tmp/w02-tun-stub.XXXXXX); ST=$(mktemp -d /tmp/w02-tun-state.XXXXXX)
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
[ "${STUB_SSH_DIE:-0}" = "1" ] && { exit 1; }
# exec so the tracked PID IS the process (no orphan descendants)
exec sleep 30
STUB
cat > "$BIN/ss" <<'STUB'
#!/usr/bin/env bash
[ "${STUB_SS_FAIL:-0}" = "1" ] && { echo "ss failed" >&2; exit 2; }
cat "$STUB_STATE/ss.out" 2>/dev/null || true
exit 0
STUB
chmod +x "$BIN/ssh" "$BIN/ss"
export PATH="$BIN:$PATH" STUB_LOG="$ST/calls.log" STUB_PIDS="$ST/pids" STUB_STATE="$ST"
cleanup_fixture(){
  local rc=$?
  trap - EXIT
  local cleanup_rc=0
  tunnel_cleanup || cleanup_rc=$?
  [ "$cleanup_rc" -ne 0 ] && rc=1
  for pf in "$ST"/manifest*; do
    [ -f "$pf" ] || continue
    while IFS= read -r line; do
      pid=$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9]*\).*/\1/p')
      [ -n "$pid" ] || continue
      if kill -0 "$pid" 2>/dev/null; then
        kill "$pid" 2>/dev/null || rc=1
        for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
        kill -0 "$pid" 2>/dev/null && { kill -9 "$pid" 2>/dev/null || rc=1; }
        wait "$pid" 2>/dev/null || true
      fi
      kill -0 "$pid" 2>/dev/null && rc=1
    done < "$pf"
  done
  sleep 0.3
  rm -rf -- "$BIN" "$ST" 2>/dev/null || true
  exit "$rc"
}
tunnel_install_trap(){ trap cleanup_fixture EXIT; }
tunnel_install_trap
PASS=0; FAIL=0
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
fresh(){ rm -f "$ST/pids" "$ST/calls.log" "$ST/ss.out"; : > "$ST/pids"; : > "$ST/calls.log"; unset STUB_SSH_DIE STUB_SS_FAIL; }

# 1. second port occupied -> first created tunnel cleaned, foreign listener untouched
fresh; echo "LISTEN 0 511 127.0.0.1:45998 " > "$ST/ss.out"
M=$ST/manifest1; tunnel_init owner-1 "$M"
tunnel_acquire stub "$ST/log" "45991:127.0.0.1:1" "45998:127.0.0.1:2"
rc=$?

check "second-failure rc1" '[ "$rc" -eq 1 ]'
check "reason port occupied" '[ "$TUNNEL_FAIL_REASON" = "port_occupied:45998" ]'
first_pid=$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' "$M")
check "first tunnel created" '[ -n "$first_pid" ]'
check "foreign port not forwarded by ssh" '! grep -q "127.0.0.1:45998" "$ST/calls.log"'
tunnel_cleanup
check "first tunnel terminated" '! kill -0 "$first_pid" 2>/dev/null'

# 2. ss failure -> zero ssh calls, no PIDs
fresh; export STUB_SS_FAIL=1
M=$ST/manifest2; tunnel_init owner-2 "$M"
tunnel_acquire stub "$ST/log2" "45992:127.0.0.1:1"
rc=$?

check "ss failure rc1" '[ "$rc" -eq 1 ]'
check "ss failure reason" '[ "$TUNNEL_FAIL_REASON" = "ss_failure" ]'
check "zero ssh calls" '[ ! -s "$ST/calls.log" ]'

# 3. success -> both PIDs tracked and terminated by cleanup
fresh
M=$ST/manifest3; tunnel_init owner-3 "$M"
tunnel_acquire stub "$ST/log3" "45993:127.0.0.1:1" "45994:127.0.0.1:2"
rc=$?

check "acquire success rc0" '[ "$rc" -eq 0 ]'
p1=$(sed -n '1p' "$M" | sed -n 's/.*pid=\([0-9]*\).*/\1/p'); p2=$(sed -n '2p' "$M" | sed -n 's/.*pid=\([0-9]*\).*/\1/p')
check "two owned pids" '[ -n "$p1" ] && [ -n "$p2" ]'
check "two manifest records were created" '[ "$(grep -c "owned:" "$M")" -eq 2 ]'
tunnel_cleanup
check "both terminated" '! kill -0 "$p1" 2>/dev/null && ! kill -0 "$p2" 2>/dev/null'

printf 'TUNNEL_LIFECYCLE_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
