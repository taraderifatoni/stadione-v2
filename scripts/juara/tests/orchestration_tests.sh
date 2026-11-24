#!/usr/bin/env bash
# Deterministic tests of entrypoint orchestration guards (no network/secret values).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
EP="$ROOT/scripts/juara/final_evidence_entrypoint.sh"
LOG=$(mktemp /tmp/w02-orch.XXXXXX)
PASS=0; FAIL=0
check() { if eval "$2"; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "FAIL $1"; fi; }

# Unsupported override must be rejected BEFORE any side effect (exit 2).
(
  cd "$ROOT"
  JUARA_DB_STAGE=other_stage JUARA_OWNER_PASSWORD=x JUARA_SD_PASSWORD=y \
    bash "$EP" >"$LOG" 2>&1
); rc=$?
check "unsupported override rejected" '[ "$rc" -eq 2 ]'
check "rejection is explicit" 'grep -q "full propagation" "$LOG"'

# Missing credentials must be rejected before any side effect (nonzero, no marker message).
(
  cd "$ROOT"
  env -u JUARA_OWNER_PASSWORD -u JUARA_SD_PASSWORD bash "$EP" >"$LOG" 2>&1
); rc=$?
check "missing credentials rejected" '[ "$rc" -ne 0 ]'
check "no remote work attempted" '! grep -q "MIGRATIONS\|staging setup" "$LOG"'

# Ownership marker is acquired before setup: source order assertion.
MARKER_LINE=$(grep -n 'acquire exclusive ownership marker' "$EP" | cut -d: -f1)
SETUP_LINE=$(grep -n 'staging setup' "$EP" | head -1 | cut -d: -f1)
check "marker acquired before setup" '[ -n "$MARKER_LINE" ] && [ -n "$SETUP_LINE" ] && [ "$MARKER_LINE" -lt "$SETUP_LINE" ]'

# Marker removal happens only after success verification in cleanup.
CLN="$ROOT/scripts/juara/cleanup_evidence.sh"
RM_LINE=$(grep -n 'remove owner marker after verification' "$CLN" | cut -d: -f1)
OK_LINE=$(grep -n 'CLEANUP_OK' "$CLN" | head -1 | cut -d: -f1)
check "marker retained until verified" '[ -n "$RM_LINE" ] && [ -n "$OK_LINE" ] && [ "$RM_LINE" -lt "$OK_LINE" ]'

printf 'ORCH_TESTS pass=%d fail=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
