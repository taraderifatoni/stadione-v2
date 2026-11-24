#!/usr/bin/env bash
# Stateful local tests of isolated_auth_bootstrap lease behaviour (stub ssh, no remote writes).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
BIN=$(mktemp -d /tmp/w02-authstub.XXXXXX); STATE=$(mktemp -d /tmp/w02-authstate.XXXXXX)
PASS=0; FAIL=0
mkdir -p "$STATE/lock"
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
args="$*"
echo "$args" >> /tmp/as.log
case "$args" in
  *"mkdir $STUB_LOCK/exec"*) mkdir "$STUB_LOCK/exec" 2>/dev/null && exit 0 || exit 1 ;;
  *"cat $STUB_LOCK/manifest"*) cat "$STUB_LOCK/manifest" 2>/dev/null || exit 1 ;;
  *"docker inspect"*) echo 172.16.2.3; exit 0 ;;
  *"curl -s -o /dev/null"*) echo 200; exit 0 ;;
  *"rmdir $STUB_LOCK/exec"*) rmdir "$STUB_LOCK/exec" 2>/dev/null || true; exit 0 ;;
  *printf*) printf '%s\n' "$W02_AUTH_OWNER" w02-gotrue-test w02_auth_stage w02_auth active > "$STUB_LOCK/manifest"; exit 0 ;;
esac
exit 0
STUB
chmod +x "$BIN/ssh"
export PATH="$BIN:$PATH" STUB_LOCK="$STATE/lock" W02_AUTH_LOCK="$STATE/lock" W02_AUTH_OWNER=owner-1 JUARA_AUTH_HOST=stub
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
run(){ (cd "$ROOT" && W02_AUTH_OWNER="$1" bash scripts/juara/isolated_auth_bootstrap.sh) >"$STATE/out" 2>&1; return $?; }

# first run acquires, adopts healthy fixture, releases exec lease
run owner-1; check "run1 success" '[ $? -eq 0 ]'
check "exec lease released" '[ ! -d "$STATE/lock/exec" ]'
check "manifest owner recorded" '[ "$(head -1 "$STATE/lock/manifest")" = owner-1 ]'
# second same-owner run succeeds and releases
run owner-1; check "run2 success" '[ $? -eq 0 ]'
check "run2 lease released" '[ ! -d "$STATE/lock/exec" ]'
# foreign owner refused with zero mutation
cp "$STATE/lock/manifest" "$STATE/manifest.before"
run owner-2; rc=$?; check "foreign refused" '[ "$rc" -eq 2 ]'
check "foreign zero mutation" 'cmp -s "$STATE/lock/manifest" "$STATE/manifest.before"'
check "foreign no exec lease" '[ ! -d "$STATE/lock/exec" ]'
# held lease is refused (concurrency), then succeeds after release
mkdir -p "$STATE/lock/exec"
run owner-1; rc=$?; check "held lease refused" '[ "$rc" -eq 5 ]'
rmdir "$STATE/lock/exec"
run owner-1; check "sequential retry succeeds" '[ $? -eq 0 ]'
printf 'AUTH_LIFECYCLE_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
