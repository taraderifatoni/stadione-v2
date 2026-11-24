#!/usr/bin/env bash
# W02-reworked: one reproducible release-evidence entry point.
# Early cleanup trap -> isolated env0600 -> preflight -> pinned build -> HTTP -> rollback.
# Cleanup is VERIFIED on success and on injected failure; failures propagate.
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"

LOG=docs/juara/rehearsal-logs/entrypoint.log
SOURCE_SHA=$(git rev-parse HEAD)
RUNNER_SHA=$(sha256sum scripts/juara/http_assertions.py scripts/juara/final_evidence_entrypoint.sh scripts/juara/cleanup_evidence.sh | sha256sum | cut -d' ' -f1)
DIRTY=$(git diff --stat | tail -1 | tr -s ' ' | cut -c1-120)
: > "$LOG"
log() { printf '%s\n' "$*" | tee -a "$LOG"; }
fail() { log "ASSERT_FAIL: $*"; exit 1; }

APP_URL=${JUARA_APP_URL:-http://127.0.0.1:3105}
PROXY_URL=${JUARA_PROXY_URL:-http://127.0.0.1:3104}
DB_HOST=${JUARA_DB_HOST:-root@31.97.49.146}
DB_CONTAINER=${JUARA_DB_CONTAINER:-supabase-db-zurmq2lrm9hj510fmnj1seqr}
for u in "$APP_URL" "$PROXY_URL"; do
  host=${u#*://}; host=${host%%:*}
  [ "$host" = "127.0.0.1" ] || [ "$host" = "localhost" ] || fail "non-local endpoint $u"
done
for p in 3103 3104 3105 3106; do ss -ltn 2>/dev/null | grep -q ":$p " && fail "port $p already occupied"; done

# --- Isolated environment created BEFORE any secret is fetched -----------------
TMPDIR_EV=$(mktemp -d /tmp/w02-evidence.XXXXXX)
chmod 700 "$TMPDIR_EV"
ENV_FILE="$ROOT/.env.production.local"
BACKUP_ENV="$TMPDIR_EV/env.production.local.bak"
CANDIDATE_ENV="$TMPDIR_EV/candidate.env"
APP_PID=""; PROXY_PID=""; TUNNEL_PID=""
export EV_LOG="$LOG" EV_TMPDIR="$TMPDIR_EV" EV_BACKUP_ENV="$BACKUP_ENV" EV_ENV_FILE="$ENV_FILE"

cleanup() {
  local rc=$?
  export EV_APP_PID="$APP_PID" EV_PROXY_PID="$PROXY_PID" EV_TUNNEL_PID="$TUNNEL_PID"
  if bash scripts/juara/cleanup_evidence.sh; then
    [ "$rc" -eq 0 ] && log "ENTRYPOINT_PASS source_sha=$SOURCE_SHA candidate_build=${BUILD_ID:-n/a} artifact_sha=${ARTIFACT_SHA:-n/a}"
  else
    log "ASSERT_FAIL: cleanup verification failed (entry exit=$rc)"
    rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT   # registered before any side effect

log "source_sha=$SOURCE_SHA runner_sha256=$RUNNER_SHA dirty=$DIRTY"
log "boundary: auth=production GoTrue; REST/DB=isolated staging juara_evclose_stage"

# 1. Clean staging (target guard, nonempty fixture, cutover rollback proof).
scp -o ConnectTimeout=20 database/juara/migrations/*.sql root@"$DB_HOST":/tmp/juara-mig-staging/ >/dev/null
scp -o ConnectTimeout=20 scripts/juara/evidence_closure_rehearsal.sh root@"$DB_HOST":/tmp/evclose.sh >/dev/null
ssh -o ConnectTimeout=20 "$DB_HOST" "docker rm -f pgrst-evclose >/dev/null 2>&1 || true
  docker exec $DB_CONTAINER psql -U postgres -d postgres -q \
    -c 'DROP DATABASE IF EXISTS juara_evclose_stage_fail;' \
    -c 'DROP DATABASE IF EXISTS juara_evclose_stage;' \
    -c 'DROP ROLE IF EXISTS pgrst_evclose;'
  chmod 700 /tmp/evclose.sh && bash /tmp/evclose.sh --keep" >>"$LOG" 2>&1 || fail "staging setup"
scp -o ConnectTimeout=20 "$DB_HOST":/tmp/juara-evclose.log docs/juara/rehearsal-logs/evidence-closure-runner.log >/dev/null
grep -q 'ASSERT_PASS: cutover_atomic' docs/juara/rehearsal-logs/evidence-closure-runner.log || fail "cutover assertion missing"

# 2. Isolated candidate env; backup existing env before overwriting.
[ -f "$ENV_FILE" ] && { cp "$ENV_FILE" "$BACKUP_ENV"; chmod 600 "$BACKUP_ENV"; }
scp -o ConnectTimeout=20 "$DB_HOST":/opt/stadione/.env.production "$TMPDIR_EV/stadione-env.txt" >/dev/null || fail "cannot read staging env source"
chmod 600 "$TMPDIR_EV/stadione-env.txt"
python3 - "$TMPDIR_EV/stadione-env.txt" "$CANDIDATE_ENV" >>"$LOG" 2>&1 <<'PY' || fail "candidate env build"
import sys
from pathlib import Path
remote = Path(sys.argv[1])
keys = [l for l in remote.read_text().splitlines() if l.startswith(('NEXT_PUBLIC_SUPABASE_ANON_KEY=', 'SUPABASE_SERVICE_ROLE_KEY='))]
local = Path('.env.local').read_text().splitlines()
juara = [l for l in local if l.startswith(('JUARA_ENCRYPTION_KEYS=', 'JUARA_ACTIVE_KEY_ID='))]
out = ['NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3104'] + keys + juara
Path(sys.argv[2]).write_text('\n'.join(out) + '\n')
PY
chmod 600 "$CANDIDATE_ENV"
cp "$CANDIDATE_ENV" "$ENV_FILE"

# 3. Preflight guards + malformed regression, using the isolated env (not a helper substitute).
bash scripts/juara/release_checks.sh "$CANDIDATE_ENV" >>"$LOG" 2>&1 || fail "release preflight"

# 4. Pinned build + real artifact identity (not package.json).
PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH" npm run build >>"$LOG" 2>&1 || fail "candidate build"
BUILD_ID=$(cat .next/BUILD_ID)
ARTIFACT_SHA=$(printf '%s\n' "$BUILD_ID"; find .next/server/app .next/static -type f -print0 2>/dev/null | sort -z | xargs -0 sha256sum 2>/dev/null | sha256sum | cut -d' ' -f1) || fail "artifact pin"
log "candidate_build_id=$BUILD_ID source_sha=$SOURCE_SHA artifact_sha256=$ARTIFACT_SHA"

# 5. Runtime: tunnel + proxy + app, all tracked for cleanup.
ssh -o ConnectTimeout=15 -N -L 3103:127.0.0.1:3103 "$DB_HOST" >"$TMPDIR_EV/entry-tunnel.log" 2>&1 &
TUNNEL_PID=$!
JUARA_REST_PORT=3103 JUARA_PROXY_PORT=3104 /home/taradfs/.nvm/versions/node/v24.16.0/bin/node scripts/juara/local-supabase-proxy.js >"$TMPDIR_EV/entry-proxy.log" 2>&1 &
PROXY_PID=$!
PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH" npm run start -- -p 3105 >"$TMPDIR_EV/entry-app.log" 2>&1 &
APP_PID=$!

for i in $(seq 1 30); do curl -fsS -o /dev/null "$APP_URL/juara/login" && break; sleep 1; done
curl -fsS -o /dev/null "$APP_URL/juara/login" || fail "app did not bind 3105"
ANON=$(grep '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$CANDIDATE_ENV" | cut -d= -f2-)
[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$PROXY_URL/rest/v1/juara_clubs?select=id&limit=1" -H "apikey: $ANON")" = "200" ] || fail "staging REST proxy not ready"
ss -ltnp 2>/dev/null | grep -q ':3105 ' || fail "port owner not verifiable"
CLUB=$(ssh -o ConnectTimeout=20 "$DB_HOST" "docker exec $DB_CONTAINER psql -U postgres -d juara_evclose_stage -tA -q -c \"select name from juara_clubs order by name limit 1;\"")
[ "$CLUB" = "Fixture Club" ] || fail "backend is not staging fixture: $CLUB"
log "runtime_backend=$CLUB build_id=$BUILD_ID port=3105 pid=$APP_PID"

JUARA_APP_URL="$APP_URL" JUARA_PROXY_URL="$PROXY_URL" python3 scripts/juara/http_assertions.py >>"$LOG" 2>&1 || fail "HTTP assertions"
grep -q 'ASSERTIONS_PASS' docs/juara/rehearsal-logs/http-assertions.log || fail "assertion marker missing"
JUARA_OWNER_PASSWORD="$JUARA_OWNER_PASSWORD" bash scripts/juara/app_rollback_rehearsal.sh >>"$LOG" 2>&1 || fail "rollback app rehearsal"
grep -q 'ROLLBACK_APP_SMOKE_PASS' docs/juara/rehearsal-logs/app-rollback.log || fail "rollback smoke marker missing"

log "ENTRYPOINT_CHECKS_DONE source_sha=$SOURCE_SHA candidate_build=$BUILD_ID artifact_sha=$ARTIFACT_SHA"
