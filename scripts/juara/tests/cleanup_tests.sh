#!/usr/bin/env bash
# Deterministic local tests of the ACTUAL cleanup_evidence.sh (no network).
# Stubs ssh/ss/docker via PATH; asserts real postconditions on env files.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
SCRIPT="$ROOT/scripts/juara/cleanup_evidence.sh"
BIN=$(mktemp -d /tmp/w02-stub.XXXXXX)
WORK=$(mktemp -d /tmp/w02-tests.XXXXXX)
PASS=0; FAIL=0

stub() {
cat > "$BIN/ssh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$STUB_LOG"
case "${STUB_MODE:-ok}" in
  down) echo "ssh unreachable" >&2; exit 255 ;;
  queryfail) if [[ "$*" == *"pg_database"* ]]; then echo "query failed" >&2; exit 1; fi ;;
  rolepresent) if [[ "$*" == *"pg_roles"* ]]; then echo "1"; exit 0; fi ;;
esac
if [[ "$*" == *"pg_database"* || "$*" == *"pg_roles"* || "$*" == *"grep -c"* ]]; then echo "0"; fi
exit 0
EOF
cat > "$BIN/ss" <<'EOF'
#!/usr/bin/env bash
exit 1   # no ports bound in stub
EOF
cat > "$BIN/docker" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$BIN/ssh" "$BIN/ss" "$BIN/docker"
}
stub

run_cleanup() {
  local expected_rc=$1; shift
  (
    export PATH="$BIN:$PATH" STUB_LOG="$WORK/ssh.log"
    export EV_LOG="$WORK/log" EV_TMPDIR="$WORK/tmp" EV_SSH_TARGET="${TARGET:-root@31.97.49.146}"
    export EV_DB_CONTAINER=supabase-db-zurmq2lrm9hj510fmnj1seqr EV_DB_STAGE=juara_evclose_stage
    export EV_DB_ROLE=pgrst_evclose EV_PGRST_CONTAINER=pgrst-evclose EV_RESOURCE_OWNER="test-owner"
    export EV_PORTS="45999" EV_ORIGINAL_EXISTS="${OE:-0}" EV_CANDIDATE_WRITTEN="${CW:-0}"
    export EV_ORIGINAL_MODE="${OM:-}" EV_ORIGINAL_HASH="${OH:-}" EV_ENV_FILE="${EF:-$WORK/env}"
    export EV_BACKUP_ENV="${EB:-$WORK/backup}"
    bash "$SCRIPT" >"$WORK/out" 2>&1
  ); local rc=$?
  if [ "$rc" -eq "$expected_rc" ]; then PASS=$((PASS+1)); else
    FAIL=$((FAIL+1)); echo "FAIL expected_rc=$expected_rc got=$rc"; cat "$WORK/out"
  fi
}
check() { if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
reset() { rm -rf "$WORK"; mkdir -p "$WORK"; : > "$WORK/ssh.log"; stub; }

# 1. original absent, candidate written -> candidate removed, CLEANUP_OK
reset; printf 'CANDIDATE=1\n' > "$WORK/env"; chmod 600 "$WORK/env"
CW=1 run_cleanup 0
check "no original: candidate removed" '[ ! -e "$WORK/env" ]'
check "no original: CLEANUP_OK" 'grep -q CLEANUP_OK "$WORK/out"'

# 2. original present (mode 640) -> exact restore
reset; printf 'ORIGINAL=1\n' > "$WORK/env"; chmod 640 "$WORK/env"
OH=$(sha256sum "$WORK/env" | cut -d' ' -f1)
cp "$WORK/env" "$WORK/backup"; chmod 600 "$WORK/backup"
OE=1 CW=1 OM=640 OH="$OH" run_cleanup 0
check "original restored" '[ "$(sha256sum "$WORK/env" | cut -d" " -f1)" = "$OH" ]'
check "original mode restored" '[ "$(stat -c %a "$WORK/env")" = "640" ]'
check "original: CLEANUP_OK" 'grep -q CLEANUP_OK "$WORK/out"'

# 3. fail before backup: original exists, candidate NOT written -> untouched
reset; printf 'ORIGINAL=1\n' > "$WORK/env"; chmod 640 "$WORK/env"
OH=$(sha256sum "$WORK/env" | cut -d' ' -f1)
OE=1 CW=0 OM=640 OH="$OH" run_cleanup 0
check "pre-backup failure preserves env" '[ -f "$WORK/env" ] && [ "$(sha256sum "$WORK/env" | cut -d" " -f1)" = "$OH" ]'

# 4. unreachable SSH must NOT be reported as clean
reset; STUB_MODE=down OE=0 CW=1 run_cleanup 1
check "unreachable ssh rejected" 'grep -q "unreachable SSH" "$WORK/out"'

# 5. remote query failure must NOT be treated as absence
reset; STUB_MODE=queryfail OE=0 CW=1 run_cleanup 1
check "query failure rejected" 'grep -q "check failed" "$WORK/out"'

# 6. role still present rejected
reset; STUB_MODE=rolepresent OE=0 CW=1 run_cleanup 1
check "role present rejected" 'grep -q "role .* still present" "$WORK/out"'

# 7. custom target propagated to cleanup
reset; TARGET=qa@staging.internal OE=0 CW=1 run_cleanup 0
check "custom SSH target used" 'grep -q "qa@staging.internal" "$WORK/ssh.log"'

printf 'CLEANUP_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
