#!/usr/bin/env bash
# Local stateful stub tests: unsafe target / foreign lock refused with ZERO remote mutation.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd)
BIN=$(mktemp -d /tmp/w01-m16-stub.XXXXXX); ST=$(mktemp -d /tmp/w01-m16-state.XXXXXX)
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$STUB_LOG"
case "$*" in
  *"mkdir /tmp/w01-mig16-"*"lock 2>/dev/null"*) [ "${STUB_LOCK_HELD:-0}" = 1 ] && exit 1; mkdir -p "${STUB_LOCK_PATH}"; exit 0 ;;
esac
exit 0
STUB
chmod +x "$BIN/ssh"
export PATH="$BIN:$PATH" STUB_LOG="$ST/calls" STUB_LOCK_PATH="$ST/lock"
PASS=0; FAIL=0
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
run(){ (cd "$ROOT" && bash docs/execution/rehearsals/w01_mig16_rehearsal.sh) >"$ST/out" 2>&1; echo $?; }
: > "$ST/calls"
rc=$(W01_STAGE=production run); check "fixed stage override refused" '[ "$rc" -ne 0 ]'
check "no remote mutation on override" '[ ! -s "$ST/calls" ]'
: > "$ST/calls"; export STUB_LOCK_HELD=1
rc=$(run); check "foreign/held lock refused" '[ "$rc" -ne 0 ]'
check "no mutation beyond lock probe" '[ "$(grep -c "CREATE DATABASE\|DROP DATABASE\|docker cp" "$ST/calls")" -eq 0 ]'
unset STUB_LOCK_HELD
printf 'MIG16_REFUSAL_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
