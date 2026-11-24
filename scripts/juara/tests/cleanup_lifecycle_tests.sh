#!/usr/bin/env bash
# Stateful tests for the REAL isolated_auth_cleanup.sh (stub ssh; no remote writes).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
BIN=$(mktemp -d /tmp/w02-clstub.XXXXXX); ST=$(mktemp -d /tmp/w02-clstate.XXXXXX)
mkdir -p "$ST/lock"
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
a="$*"
case "$a" in
  *printf*released*) printf '%s\n' owner-1 w02-gotrue-test w02_auth_stage w02_auth released > "$CL_ROOT/manifest"; exit 0 ;;
  *rm*manifest*) rm -f "$CL_ROOT/manifest"; rmdir "$CL_ROOT" 2>/dev/null; exit 0 ;;
  *"mkdir -p"*) mkdir -p "$CL_ROOT" 2>/dev/null; exit $? ;;
  *mkdir*exec*) mkdir "$CL_ROOT/exec" 2>/dev/null; exit $? ;;
  *"test -f"*manifest*) [ -f "$CL_ROOT/manifest" ]; exit $? ;;
  *"cat"*manifest*) cat "$CL_ROOT/manifest" 2>/dev/null; exit $? ;;
  *"docker rm -f"*) echo "docker rm -f w02-gotrue-test" >> "$CL_LOG"; rm -f "$CL_STATE/container"; exit 0 ;;
  *"psql -U postgres -d postgres -q -v ON_ERROR_STOP=1"*) echo "SQL DROP" >> "$CL_LOG"; rm -f "$CL_STATE/db" "$CL_STATE/role"; exit 0 ;;
  *"docker ps -a"*) [ -f "$CL_STATE/container" ] && echo w02-gotrue-test; exit 0 ;;
  *"pg_database"*) [ -f "$CL_STATE/db" ] && echo 1 || echo 0; exit 0 ;;
  *"pg_roles"*) [ -f "$CL_STATE/role" ] && echo 1 || echo 0; exit 0 ;;
  *rmdir*exec*) echo "RMDIR_EXEC" >> "$CL_LOG"; [ -f "$CL_STATE/fail_release" ] && exit 1; rmdir "$CL_ROOT/exec" 2>/dev/null; exit $? ;;
  *"rm -f"*manifest*rmdir*) rm -f "$CL_ROOT/manifest"; rmdir "$CL_ROOT" 2>/dev/null; exit $? ;;
  *) echo "UNKNOWN_SSH: $a" >> "$CL_LOG"; exit 99 ;;
esac
STUB
chmod +x "$BIN/ssh"
export PATH="$BIN:$PATH" CL_ROOT="$ST/lock" CL_STATE="$ST" CL_LOG="$ST/cmds.log" \
  W02_AUTH_LOCK="$ST/lock" W02_AUTH_OWNER=owner-1 JUARA_AUTH_HOST=stub STUB_RELEASE_FAIL=${STUB_RELEASE_FAIL:-0}
PASS=0; FAIL=0
check(){ if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }
seed(){ rm -rf "$ST/lock"; mkdir -p "$ST/lock"; printf '%s\n' owner-1 w02-gotrue-test w02_auth_stage w02_auth active > "$ST/lock/manifest"; touch "$ST/container" "$ST/db" "$ST/role"; : > "$CL_LOG"; }

# success: resources removed, lease released, manifest released, exit 0
seed
(cd "$ROOT" && bash scripts/juara/isolated_auth_cleanup.sh) >"$ST/out" 2>&1; rc=$?
check "cleanup success rc0" '[ "$rc" -eq 0 ]'
check "resources gone" '[ ! -e "$ST/container" ] && [ ! -e "$ST/db" ] && [ ! -e "$ST/role" ]'
check "lease released" '[ ! -d "$ST/lock/exec" ]'
check "manifest released state" '[ "$(sed -n 5p "$ST/lock/manifest" 2>/dev/null)" = released ]'
check "ownership released marker2" 'grep -q CLEANUP_MARKED_RELEASED "$ST/out"'
# retry after success: no-op must not mutate
before=$(grep -v RMDIR_EXEC "$CL_LOG")
(cd "$ROOT" && bash scripts/juara/isolated_auth_cleanup.sh) >"$ST/out2" 2>&1; rc=$?
check "retry rc0" '[ "$rc" -eq 0 ]'
check "retry no mutation" '[ "$(grep -v RMDIR_EXEC "$CL_LOG")" = "$before" ]'
# held lease: zero mutation, exit nonzero
seed; mkdir -p "$ST/lock/exec"
(cd "$ROOT" && bash scripts/juara/isolated_auth_cleanup.sh) >"$ST/out3" 2>&1; rc=$?
check "held lease refused" '[ "$rc" -eq 5 ]'
check "held lease zero mutation" '[ "$(grep -c "docker rm -f" "$CL_LOG" || true)" = "0" ]'
# released manifest + real injected exec-rmdir failure must be nonzero, no success marker
seed
rm -f "$ST/container" "$ST/db" "$ST/role"
printf '%s\n' owner-1 w02-gotrue-test w02_auth_stage w02_auth released > "$ST/lock/manifest"
: > "$CL_LOG"; touch "$ST/fail_release"
(cd "$ROOT" && bash scripts/juara/isolated_auth_cleanup.sh) >"$ST/out4" 2>&1; rc=$?
rm -f "$ST/fail_release"
check "release failure path reached" 'grep -q "RMDIR_EXEC" "$CL_LOG"'
check "no success marker" '! grep -q "ALREADY_VERIFIED\|CLEANUP_OK" "$ST/out4"' 
check "failed release rc nonzero" '[ "$rc" -ne 0 ]'
printf 'CLEANUP_LIFECYCLE_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
