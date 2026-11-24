#!/usr/bin/env bash
# W02 tenant verification packet. Run ONLY after the owned SSH tunnel is restored.
# Sanitized output: statuses, booleans, row counts and role names only. No tokens/passwords printed.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/scripts/juara/lib/tunnels.sh"
HOST=${JUARA_SSH_TARGET:-root@31.97.49.146}
PROXY=http://127.0.0.1:3199
LOG=docs/juara/rehearsal-logs/tenant-verify-$(date -u +%Y%m%dT%H%M%SZ).log
: > "$LOG"
log(){ printf '%s\n' "$*" | tee -a "$LOG"; }
fail(){ log "TENANT_VERIFY_FAIL: $*"; exit 1; }

# 1. Connectivity + own-process tunnel health (bounded probe, no retry storm).
ssh -o BatchMode=yes -o ConnectTimeout=8 "$HOST" "true" || fail "SSH unreachable"
OWNER=$(date -u +%Y%m%dT%H%M%SZ)-$$
tunnel_init "$OWNER" "$LOG.owner"
tunnel_acquire "$HOST" "$LOG" "13999:127.0.0.1:3999" "13103:127.0.0.1:3103" || fail "tunnel acquire: ${TUNNEL_FAIL_REASON}"
sleep 1
[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:13999/health)" = 200 ] || fail "isolated Auth health"
[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 'http://127.0.0.1:13103/venues?select=id&limit=1')" = 200 ] || fail "isolated REST health"
[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$PROXY/rest/v1/venues?select=id&limit=1")" = 200 ] || fail "candidate proxy REST"

# 2. Session -> user -> membership -> club, per QA role, with ROW CONTENT checks.
python3 scripts/juara/tenant_assert.py "$PROXY" | tee -a "$LOG"
TA_RC=${PIPESTATUS[0]}
[ "$TA_RC" -eq 0 ] && grep -q TENANT_ASSERT_PASS "$LOG" || fail "tenant assertions (rc=$TA_RC)"

# 3. Tenant check receipt is separate from the EXIT cleanup receipt (WRAPPER_OK/FAIL).
log "TENANT_CHECK_OK build=$(cat .next/BUILD_ID)"
# Browser journey must run HERE, inside the owned tunnel lifetime, before script exit.
