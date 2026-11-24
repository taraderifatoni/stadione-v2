#!/usr/bin/env bash
# Stateful deterministic tests of the ACTUAL cleanup_evidence.sh (no network).
# Stub ssh/ss/docker track resource state instead of always returning "absent".
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
SCRIPT="$ROOT/scripts/juara/cleanup_evidence.sh"
BIN=$(mktemp -d /tmp/w02-stub.XXXXXX); WORK=$(mktemp -d /tmp/w02-tests.XXXXXX)
PASS=0; FAIL=0

make_stubs() {
cat > "$BIN/ssh" <<'EOF'
#!/usr/bin/env bash
printf 'ssh %s\n' "$*" >> "$STUB_LOG"
case "$*" in
  *"test -f "*"marker"*) [ -f "$STUB_STATE/marker" ] && exit 0 || exit 1 ;;
  *"docker rm -f"*)
     if [ "${STUB_RM_FAIL:-0}" = 1 ]; then echo "rm failed" >&2; exit 1; fi
     rm -f "$STUB_STATE/container"; exit 0 ;;
  *"docker ps -a"*) [ -f "$STUB_STATE/container" ] && echo "pgrst-evclose" || true; exit 0 ;;
  *"DROP DATABASE"*) [ "${STUB_DROP_FAIL:-0}" = 1 ] && { echo "drop failed" >&2; exit 1; }; rm -f "$STUB_STATE/db" "$STUB_STATE/role"; exit 0 ;;
  *"pg_database"*) [ -f "$STUB_STATE/db" ] && echo 1 || echo 0; exit 0 ;;
  *"pg_roles"*) [ -f "$STUB_STATE/role" ] && echo 1 || echo 0; exit 0 ;;
  *"rm -f "*"marker"*) rm -f "$STUB_STATE/marker"; exit 0 ;;
esac
exit 0
EOF
cat > "$BIN/ss" <<'EOF'
#!/usr/bin/env bash
[ "${STUB_SS_FAIL:-0}" = 1 ] && { echo "ss failed" >&2; exit 2; }
[ -f "$STUB_STATE/port" ] && echo "LISTEN 0 511 127.0.0.1:45999 "
exit 0
EOF
cat > "$BIN/docker" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$BIN/ssh" "$BIN/ss" "$BIN/docker"
}
make_stubs

run_cleanup() {
  local expected_rc=$1
  (
    export PATH="$BIN:$PATH" STUB_LOG="$WORK/ssh.log" STUB_STATE="$WORK/state"
    export EV_LOG="$WORK/log" EV_TMPDIR="$WORK/tmp"
    export EV_SSH_TARGET="${TARGET:-root@31.97.49.146}" EV_DB_CONTAINER=supabase-db-zurmq2lrm9hj510fmnj1seqr
    export EV_DB_STAGE=juara_evclose_stage EV_DB_ROLE=pgrst_evclose EV_PGRST_CONTAINER=pgrst-evclose
    export EV_RESOURCE_OWNER="${OWNER:-qa-owner}" EV_PORTS=45999
export EV_OWNER_MARKER="$WORK/state/marker" EV_LOCK_DIR="$WORK/state/lock" EV_LOCK_ACQUIRED=1
    export EV_ORIGINAL_EXISTS="${OE:-0}" EV_CANDIDATE_WRITTEN="${CW:-0}"
    export EV_ORIGINAL_MODE="${OM:-}" EV_ORIGINAL_HASH="${OH:-}"
    export EV_ENV_FILE="${EF:-$WORK/env}" EV_BACKUP_ENV="${EB:-$WORK/backup}"
    export EV_APP_PGID="${PGID:-}" EV_PROXY_PGID= EV_TUNNEL_PGID=
    bash "$SCRIPT" >"$WORK/out" 2>&1
  ); local rc=$?
  if [ "$rc" -eq "$expected_rc" ]; then PASS=$((PASS+1)); else
    FAIL=$((FAIL+1)); echo "FAIL expected_rc=$expected_rc got=$rc"; cat "$WORK/out"
  fi
}
check() { if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
reset() {
  unset STUB_RM_FAIL STUB_SS_FAIL STUB_DROP_FAIL PGID TARGET OE CW OM OH EF EB
  export STUB_RM_FAIL=0 STUB_SS_FAIL=0 STUB_DROP_FAIL=0
  rm -rf "$WORK"; mkdir -p "$WORK/state" "$WORK/tmp"
  : > "$WORK/ssh.log"
  touch "$WORK/state/marker" "$WORK/state/container" "$WORK/state/db" "$WORK/state/role"
  make_stubs
}

# 1. full lifecycle: present resources are actually removed
reset; printf 'CANDIDATE=1\n' > "$WORK/env"; chmod 600 "$WORK/env"
CW=1 run_cleanup 0
check "container removed" '[ ! -e "$WORK/state/container" ]'
check "db removed" '[ ! -e "$WORK/state/db" ]'
check "role removed" '[ ! -e "$WORK/state/role" ]'
check "marker removed" '[ ! -e "$WORK/state/marker" ]'
check "candidate removed" '[ ! -e "$WORK/env" ]'
check "CLEANUP_OK" 'grep -q CLEANUP_OK "$WORK/out"'

# 2. no ownership marker -> refuse
reset; rm -f "$WORK/state/marker"
CW=1 run_cleanup 1
check "ownership refused" 'grep -q "ownership marker missing" "$WORK/out"'

# 3. docker rm fails and container still present -> fail
reset; export STUB_RM_FAIL=1; touch "$WORK/state/container"
CW=1 run_cleanup 1
check "rm failure surfaces" 'grep -q "still present" "$WORK/out"'

# 4. ss failure is not "ports clear"
reset; export STUB_SS_FAIL=1
CW=1 run_cleanup 1
check "ss failure surfaces" 'grep -q "port check command failed" "$WORK/out"'

# 5. port still bound
reset; touch "$WORK/state/port"
CW=1 run_cleanup 1
check "bound port surfaces" 'grep -q "port 45999 still bound" "$WORK/out"'

# 6. original env restore byte-exact with mode
reset; printf 'ORIGINAL=1\n' > "$WORK/env"; chmod 640 "$WORK/env"
OH=$(sha256sum "$WORK/env" | cut -d' ' -f1); cp "$WORK/env" "$WORK/backup"; chmod 600 "$WORK/backup"
OE=1 CW=1 OM=640 OH="$OH" run_cleanup 0
check "original restored" '[ "$(sha256sum "$WORK/env" | cut -d" " -f1)" = "$OH" ]'
check "mode restored" '[ "$(stat -c %a "$WORK/env")" = "640" ]'

# 7. forced hash mismatch -> backup preserved, exit nonzero
reset; printf 'ORIGINAL=1\n' > "$WORK/env"; cp "$WORK/env" "$WORK/backup"
OE=1 CW=1 OM=600 OH=deadbeef run_cleanup 1
check "backup preserved on mismatch" '[ -f "$WORK/backup" ]'
check "mismatch reported" 'grep -q "hash mismatch; backup preserved" "$WORK/out"'

# 8. process group still alive -> fail
reset
setsid sh -c 'sleep 30' >/dev/null 2>&1 & CHILD=$!
export PGID=$(ps -o pgid= -p "$CHILD" 2>/dev/null | tr -d ' ')
CW=1 run_cleanup 0
check "process group terminated" '! kill -0 "$CHILD" 2>/dev/null'
kill -9 -- "-$PGID" 2>/dev/null || true

# 9. failed DROP retains marker for retry
reset; export STUB_DROP_FAIL=1
CW=1 run_cleanup 1
check "marker retained after failed drop" '[ -f "$WORK/state/marker" ]'
check "drop failure reported" 'grep -q "remote DROP failed" "$WORK/out"'

# 10. custom SSH target propagated
reset; TARGET=qa@staging.internal CW=1 run_cleanup 0
check "custom target used" 'grep -q "qa@staging.internal" "$WORK/ssh.log"'

printf 'CLEANUP_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
