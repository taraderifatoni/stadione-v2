#!/usr/bin/env bash
# Stateful stub tests: refusal/failure paths issue NO remote mutation and retain lock.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd)
BIN=$(mktemp -d /tmp/w01-own-stub.XXXXXX); ST=$(mktemp -d /tmp/w01-own-state.XXXXXX)
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
a="$*"; echo "$a" >> "$STUB_LOG"
case "$a" in
  *"mkdir "*".lock 2>/dev/null"*) exit 0 ;;
  *"select count(*) from pg_database"*)
      [ "${STUB_QUERYFAIL:-0}" = 1 ] && exit 7
      [ "${STUB_EXISTS:-0}" = 1 ] && echo 1 || echo 0; exit 0 ;;
  *"CREATE DATABASE"*) [ "${STUB_CREATE_FAIL:-0}" = 1 ] && exit 8; exit 0 ;;
  *sha256sum*)
      base=$(printf '%s' "$a" | sed 's#.*/##')
      if [ "$base" = foundation.effective.sql ]; then
        grep -v '^CREATE EXTENSION IF NOT EXISTS pg_cron;' "$STUB_ROOT/supabase/migrations/20260730000001_foundation.sql" | sha256sum | cut -d' ' -f1
        exit 0
      fi
      local_file=$(find "$STUB_ROOT" -name "$base" 2>/dev/null | head -1)
      [ -n "$local_file" ] && sha256sum "$local_file" | cut -d' ' -f1
      exit 0 ;;
  *"DROP DATABASE"*) echo DROP_ISSUED >> "$STUB_LOG"; exit 0 ;;
  *"rm -f "*"/manifest"*) echo LOCK_REMOVED >> "$STUB_LOG"; exit 0 ;;
esac
exit 0
STUB
cat > "$BIN/scp" <<'STUB'
#!/usr/bin/env bash
echo "SCP $*" >> "$STUB_LOG"
exit 0
STUB
chmod +x "$BIN/ssh" "$BIN/scp"
export PATH="$BIN:$PATH" STUB_LOG="$ST/calls" STUB_ROOT="$ROOT"
trap 'rm -rf -- "$BIN" "$ST"' EXIT
PASS=0; FAIL=0
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
run(){ : > "$ST/calls"; (cd "$ROOT" && bash docs/execution/rehearsals/w01_mig16_rehearsal.sh) >"$ST/out" 2>&1 || true; }

STUB_EXISTS=1 run; export STUB_EXISTS
check "preexisting refused" 'grep -q "target already exists" "$ST/out"'
check "preexisting: no DROP" '! grep -q DROP_ISSUED "$ST/calls"'
check "preexisting: lock retained" '! grep -q LOCK_REMOVED "$ST/calls"'
unset STUB_EXISTS
STUB_QUERYFAIL=1 run; export STUB_QUERYFAIL
check "query failure refused" 'grep -q "existence query failed" "$ST/out"'
check "query failure: no DROP" '! grep -q DROP_ISSUED "$ST/calls"'
check "query failure: lock retained" '! grep -q LOCK_REMOVED "$ST/calls"'
unset STUB_QUERYFAIL
STUB_CREATE_FAIL=1 run; export STUB_CREATE_FAIL
check "create failure refused" 'grep -q "CREATE failed" "$ST/out"'
check "create failure: no DROP" '! grep -q DROP_ISSUED "$ST/calls"'
check "create failure: lock retained" '! grep -q LOCK_REMOVED "$ST/calls"'
unset STUB_CREATE_FAIL

# Foreign directory sentinels: exclusive mkdir must refuse and never rm -rf an adopted dir.
cat > "$BIN/ssh2" <<'STUB'
#!/usr/bin/env bash
a="$*"; echo "$a" >> "$STUB_LOG"
case "$a" in
  *"mkdir "*".lock 2>/dev/null"*) exit 0 ;;
  *"select count(*) from pg_database"*) echo 0; exit 0 ;;
  *"mkdir "*"/tmp/w01-mig16-"*" 2>/dev/null"*) exit 1 ;;
  *"rm -rf"*) echo RM_ISSUED >> "$STUB_LOG" ;;
esac
exit 0
STUB
chmod +x "$BIN/ssh2"
cp "$BIN/ssh" "$BIN/ssh.real"; cp "$BIN/ssh2" "$BIN/ssh"
export STUB_EXISTS=0; run
check "foreign host dir refused" 'grep -q "host dir already exists" "$ST/out"'
check "foreign dir: no rm -rf" '! grep -q RM_ISSUED "$ST/calls"'
check "foreign dir: lock retained" '! grep -q LOCK_REMOVED "$ST/calls"'
cp "$BIN/ssh.real" "$BIN/ssh"
printf 'MIG16_OWNERSHIP_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
