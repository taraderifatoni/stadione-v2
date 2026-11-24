#!/usr/bin/env bash
# W02-reworked: one reproducible release-evidence entry point.
# Early cleanup trap -> isolated env0600 -> preflight -> pinned build -> HTTP -> rollback.
# Cleanup is VERIFIED on success and on injected failure; failures propagate.
set -euo pipefail
umask 077
ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"

LOG=docs/juara/rehearsal-logs/entrypoint.log
SOURCE_SHA=$(git rev-parse HEAD)
RUNNER_SHA=$(sha256sum scripts/juara/http_assertions.py scripts/juara/final_evidence_entrypoint.sh scripts/juara/cleanup_evidence.sh | sha256sum | cut -d' ' -f1)
DIRTY=$(git diff --stat | tail -1 | tr -s ' ' | cut -c1-120)
: > "$LOG"
log() { printf '%s\n' "$*" | tee -a "$LOG"; }
fail() { log "ASSERT_FAIL: $*"; exit 1; }

# Reject overrides that cannot be propagated to the remote helper/assertions.
if [ -n "${JUARA_DB_STAGE:-}" ] || [ -n "${JUARA_DB_ROLE:-}" ] || [ -n "${JUARA_PGRST_CONTAINER:-}" ] || [ -n "${JUARA_SSH_TARGET:-}" ]; then
  echo "ASSERT_FAIL: external resource overrides are not supported; names are derived per run" >&2
  exit 2
fi

# Credential presence only (never values) BEFORE any remote/side effect.
: "${JUARA_OWNER_PASSWORD:?required before side effects}"
: "${JUARA_SD_PASSWORD:?required before side effects}"

APP_URL=${JUARA_APP_URL:-http://127.0.0.1:3105}
PROXY_URL=${JUARA_PROXY_URL:-http://127.0.0.1:3104}
SSH_TARGET=${JUARA_SSH_TARGET:-root@31.97.49.146}
DB_CONTAINER=${JUARA_DB_CONTAINER:-supabase-db-zurmq2lrm9hj510fmnj1seqr}
RESOURCE_OWNER=${JUARA_RESOURCE_OWNER:-w02-$(date -u +%Y%m%dT%H%M%SZ)-$$}
RUN_SUFFIX=$(printf '%s' "$RESOURCE_OWNER" | tr -cd 'a-z0-9' | cut -c1-16)
DB_STAGE="juara_evclose_stage_${RUN_SUFFIX}"
DB_ROLE="pgrst_evclose_${RUN_SUFFIX}"
PGRST_CONTAINER="pgrst-evclose-${RUN_SUFFIX}"
LOCK_DIR=/tmp/w02-evclose.lock
OWNER_MARKER="$LOCK_DIR/manifest"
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
APP_PID=""; PROXY_PID=""; TUNNEL_PID=""; LOCK_ACQUIRED=0
ORIGINAL_EXISTS=0; CANDIDATE_WRITTEN=0; ORIGINAL_MODE=""; ORIGINAL_HASH=""
export EV_LOG="$LOG" EV_TMPDIR="$TMPDIR_EV" EV_BACKUP_ENV="$BACKUP_ENV" EV_ENV_FILE="$ENV_FILE"
export EV_SSH_TARGET="$SSH_TARGET" EV_DB_CONTAINER="$DB_CONTAINER" EV_DB_STAGE="$DB_STAGE"
export EV_DB_ROLE="$DB_ROLE" EV_PGRST_CONTAINER="$PGRST_CONTAINER" EV_RESOURCE_OWNER="$RESOURCE_OWNER"
export EV_OWNER_MARKER="$OWNER_MARKER" EV_LOCK_DIR="$LOCK_DIR"
export EV_LOCK_ACQUIRED="0"

cleanup() {
  local rc=$?
  export EV_APP_PGID="${APP_PGID:-}" EV_PROXY_PGID="${PROXY_PGID:-}" EV_TUNNEL_PGID="${TUNNEL_PGID:-}"
  export EV_ORIGINAL_EXISTS="$ORIGINAL_EXISTS" EV_CANDIDATE_WRITTEN="$CANDIDATE_WRITTEN"
  export EV_ORIGINAL_MODE="$ORIGINAL_MODE" EV_ORIGINAL_HASH="$ORIGINAL_HASH"
  if bash scripts/juara/cleanup_evidence.sh; then
    [ "$rc" -eq 0 ] && log "ENTRYPOINT_PASS source_sha=$SOURCE_SHA candidate_build=${BUILD_ID:-n/a} artifact_sha=${ARTIFACT_SHA:-n/a}"
  else
    log "ASSERT_FAIL: cleanup verification failed (entry exit=$rc)"
    rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT   # registered before any side effect

# Atomic exclusive lock (mkdir is atomic) + per-run manifest, before any mutation.
if ! ssh -o ConnectTimeout=20 "$SSH_TARGET" "
    mkdir $LOCK_DIR 2>/dev/null &&
    printf '%s\n' '$RESOURCE_OWNER' '$PGRST_CONTAINER' '$DB_STAGE' '${DB_STAGE}_fail' '$DB_ROLE' > $OWNER_MARKER"; then
  fail "cannot acquire exclusive lock; another run owns staging resources"
fi
LOCK_ACQUIRED=1
export EV_LOCK_ACQUIRED=1
log "source_sha=$SOURCE_SHA runner_sha256=$RUNNER_SHA dirty=$DIRTY owner=$RESOURCE_OWNER"
log "boundary: auth=production GoTrue; REST/DB=isolated staging juara_evclose_stage"

# 1. Clean staging (target guard, nonempty fixture, cutover rollback proof).
scp -o ConnectTimeout=20 database/juara/migrations/*.sql "$SSH_TARGET":/tmp/juara-mig-staging/ >/dev/null
scp -o ConnectTimeout=20 scripts/juara/evidence_closure_rehearsal.sh "$SSH_TARGET":/tmp/evclose.sh >/dev/null
ssh -o ConnectTimeout=20 "$SSH_TARGET" "docker rm -f $PGRST_CONTAINER >/dev/null 2>&1 || true
  docker exec $DB_CONTAINER psql -U postgres -d postgres -q \
    -c 'DROP DATABASE IF EXISTS ${DB_STAGE}_fail;' \
    -c 'DROP DATABASE IF EXISTS $DB_STAGE;' \
    -c 'DROP ROLE IF EXISTS $DB_ROLE;'
  chmod 700 /tmp/evclose.sh && JUARA_STAGE='$DB_STAGE' JUARA_ROLE='$DB_ROLE' JUARA_PGRST='$PGRST_CONTAINER' bash /tmp/evclose.sh --keep" >>"$LOG" 2>&1 || fail "staging setup"
scp -o ConnectTimeout=20 "$SSH_TARGET":/tmp/juara-evclose.log docs/juara/rehearsal-logs/evidence-closure-runner.log >/dev/null
grep -q 'ASSERT_PASS: cutover_atomic' docs/juara/rehearsal-logs/evidence-closure-runner.log || fail "cutover assertion missing"

# 2. Isolated candidate env; backup existing env before overwriting.
if [ -f "$ENV_FILE" ]; then
  ORIGINAL_EXISTS=1
  ORIGINAL_MODE=$(stat -c '%a' "$ENV_FILE")
  ORIGINAL_HASH=$(sha256sum "$ENV_FILE" | cut -d' ' -f1)
  cp "$ENV_FILE" "$BACKUP_ENV" || fail "backup env"
  chmod 600 "$BACKUP_ENV" || fail "backup mode"
fi
export EV_ORIGINAL_EXISTS="$ORIGINAL_EXISTS" EV_ORIGINAL_MODE="$ORIGINAL_MODE" EV_ORIGINAL_HASH="$ORIGINAL_HASH"
scp -o ConnectTimeout=20 "$SSH_TARGET":/opt/stadione/.env.production "$TMPDIR_EV/stadione-env.txt" >/dev/null || fail "cannot read staging env source"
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
CANDIDATE_WRITTEN=1   # mark before mutation: interrupted write must still be cleaned
export EV_CANDIDATE_WRITTEN=1
cp "$CANDIDATE_ENV" "$ENV_FILE" || fail "write candidate env"

# 3. Preflight guards + malformed regression, using the isolated env (not a helper substitute).
bash scripts/juara/release_checks.sh "$CANDIDATE_ENV" >>"$LOG" 2>&1 || fail "release preflight"

# 4. Pinned build + real artifact identity (not package.json).
PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH" npm run build >>"$LOG" 2>&1 || fail "candidate build"
BUILD_ID=$(cat .next/BUILD_ID)
MANIFEST="$TMPDIR_EV/artifact-manifest.txt"
{ printf 'build_id=%s\n' "$BUILD_ID"
  find .next/server/app .next/static -type f -print0 | sort -z | xargs -0 sha256sum
} > "$MANIFEST" || fail "artifact manifest"
[ -s "$MANIFEST" ] || fail "empty artifact manifest"
ARTIFACT_SHA=$(sha256sum "$MANIFEST" | cut -d' ' -f1)
cp "$MANIFEST" docs/juara/rehearsal-logs/artifact-manifest.txt
log "candidate_build_id=$BUILD_ID source_sha=$SOURCE_SHA artifact_sha256=$ARTIFACT_SHA"

# 5. Runtime: tunnel + proxy + app, all tracked for cleanup.
setsid ssh -o ConnectTimeout=15 -N -L 3103:127.0.0.1:3103 "$SSH_TARGET" >"$TMPDIR_EV/entry-tunnel.log" 2>&1 &
TUNNEL_PGID=$!
setsid env JUARA_REST_PORT=3103 JUARA_PROXY_PORT=3104 /home/taradfs/.nvm/versions/node/v24.16.0/bin/node scripts/juara/local-supabase-proxy.js >"$TMPDIR_EV/entry-proxy.log" 2>&1 &
PROXY_PGID=$!
setsid env PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH" npm run start -- -p 3105 >"$TMPDIR_EV/entry-app.log" 2>&1 &
APP_PGID=$!

for i in $(seq 1 30); do curl -fsS -o /dev/null "$APP_URL/juara/login" && break; sleep 1; done
curl -fsS -o /dev/null "$APP_URL/juara/login" || fail "app did not bind 3105"
ANON=$(grep '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$CANDIDATE_ENV" | cut -d= -f2-)
[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$PROXY_URL/rest/v1/juara_clubs?select=id&limit=1" -H "apikey: $ANON")" = "200" ] || fail "staging REST proxy not ready"
ss -ltnp 2>/dev/null | grep -q ':3105 ' || fail "port owner not verifiable"
CLUB=$(ssh -o ConnectTimeout=20 "$SSH_TARGET" "docker exec $DB_CONTAINER psql -U postgres -d $DB_STAGE -tA -q -c \"select name from juara_clubs order by name limit 1;\"")
[ "$CLUB" = "Fixture Club" ] || fail "backend is not staging fixture: $CLUB"
log "runtime_backend=$CLUB build_id=$BUILD_ID port=3105 pgid=$APP_PGID"

JUARA_APP_URL="$APP_URL" JUARA_PROXY_URL="$PROXY_URL" python3 scripts/juara/http_assertions.py >>"$LOG" 2>&1 || fail "HTTP assertions"
grep -q 'ASSERTIONS_PASS' docs/juara/rehearsal-logs/http-assertions.log || fail "assertion marker missing"
JUARA_OWNER_PASSWORD="$JUARA_OWNER_PASSWORD" bash scripts/juara/app_rollback_rehearsal.sh >>"$LOG" 2>&1 || fail "rollback app rehearsal"
grep -q 'ROLLBACK_APP_SMOKE_PASS' docs/juara/rehearsal-logs/app-rollback.log || fail "rollback smoke marker missing"

log "ENTRYPOINT_CHECKS_DONE source_sha=$SOURCE_SHA candidate_build=$BUILD_ID artifact_sha=$ARTIFACT_SHA"
