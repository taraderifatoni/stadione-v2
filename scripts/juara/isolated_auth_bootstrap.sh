#!/usr/bin/env bash
# W02 isolated test Auth — owned, idempotent, non-production, test-only keys.
# Acquires an atomic lock + manifest before ANY mutation; adopts a matching existing fixture.
set -euo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
AUTHDB=w02_auth_stage
AUTH=w02-gotrue-test
DBROLE=w02_auth
LOCK=${W02_AUTH_LOCK:-/tmp/w02-auth.lock}
HOST=${JUARA_AUTH_HOST:-root@31.97.49.146}
OWNER=${W02_AUTH_OWNER:-w02-auth-$(date -u +%Y%m%dT%H%M%SZ)-$$}
DBIP=$(ssh -o ConnectTimeout=15 "$HOST" "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $DB")
[ -n "$DBIP" ] || { echo "AUTH_DB_IP_UNAVAILABLE"; exit 3; }

# Ownership check FIRST (zero mutation on foreign owner), then one shared execution lease.
EXISTING=$(ssh -o ConnectTimeout=15 "$HOST" "cat $LOCK/manifest 2>/dev/null" 2>/dev/null | head -1) || EXISTING=""
if [ -n "$EXISTING" ] && [ "$EXISTING" != "$OWNER" ]; then
  echo "AUTH_LOCK_FOREIGN owner=$EXISTING; refusing mutation"
  exit 2
fi
# Create persistent lock root safely, then acquire the shared execution lease atomically.
ssh -o ConnectTimeout=15 "$HOST" "mkdir -p $LOCK" >/dev/null 2>&1 || { echo "AUTH_LOCK_ROOT_FAIL"; exit 6; }
if ! ssh -o ConnectTimeout=15 "$HOST" "mkdir $LOCK/exec 2>/dev/null"; then
  echo "AUTH_CONCURRENT_RUN_REFUSED owner=$OWNER"; exit 5
fi
release_exec() {
  if ! ssh -o ConnectTimeout=15 "$HOST" "rmdir $LOCK/exec 2>/dev/null" >/dev/null 2>&1; then
    echo "AUTH_RELEASE_FAIL: exec lease not released" >&2
    exit 1
  fi
}
trap release_exec EXIT
# Re-read the FULL manifest while holding the lease (avoid stale empty-read adoption).
set +e
CURRENT=$(ssh -o ConnectTimeout=15 "$HOST" "cat $LOCK/manifest 2>/dev/null" 2>/dev/null)
CRS=$?
set -e
if [ "$CRS" -eq 1 ]; then CURRENT=""
elif [ "$CRS" -ne 0 ]; then echo "AUTH_MANIFEST_READ_FAIL rc=$CRS"; exit 2; fi
CUR_OWNER=$(printf '%s\n' "$CURRENT" | sed -n '1p')
CUR_CTR=$(printf '%s\n' "$CURRENT" | sed -n '2p')
CUR_DB=$(printf '%s\n' "$CURRENT" | sed -n '3p')
CUR_ROLE=$(printf '%s\n' "$CURRENT" | sed -n '4p')
CUR_STATE=$(printf '%s\n' "$CURRENT" | sed -n '5p')
if [ "$CUR_STATE" = "released" ]; then
  echo "AUTH_LOCK_RELEASED_STATE_REQUIRES_FRESH_SETUP owner=$CUR_OWNER"; exit 2
fi
if [ -n "$CUR_OWNER" ]; then
  if [ "$CUR_OWNER" != "$OWNER" ] || [ "$CUR_CTR" != "$AUTH" ] || [ "$CUR_DB" != "$AUTHDB" ] || [ "$CUR_ROLE" != "$DBROLE" ]; then
    echo "AUTH_LOCK_MANIFEST_MISMATCH"; exit 2
  fi
  echo "AUTH_LOCK_ADOPTED owner=$OWNER manifest_verified"
else
  ssh -o ConnectTimeout=15 "$HOST" "printf '%s\n' '$OWNER' '$AUTH' '$AUTHDB' '$DBROLE' 'active' > $LOCK/manifest.tmp && mv $LOCK/manifest.tmp $LOCK/manifest" || { echo "AUTH_MANIFEST_WRITE_FAIL"; exit 2; }
  echo "AUTH_LOCK_ACQUIRED owner=$OWNER"
fi

# Healthy existing fixture is preserved, never blindly recreated.
HEALTH=$(ssh -o ConnectTimeout=15 "$HOST" "curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:3999/health" 2>/dev/null || true)
if [ "$HEALTH" = "200" ]; then
  echo "AUTH_FIXTURE_EXISTS_AND_HEALTHY owner=$OWNER"
  exit 0
fi

# Partial setup: grant least-privilege role AFTER DB creation (grants are DB-scoped).
ssh -o ConnectTimeout=15 "$HOST" "docker exec $DB psql -U postgres -d postgres -q -c 'DROP DATABASE IF EXISTS $AUTHDB;' -c 'CREATE DATABASE $AUTHDB;' && docker exec $DB psql -U postgres -d $AUTHDB -q -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS pgcrypto;' -c 'CREATE SCHEMA IF NOT EXISTS auth;' && docker exec $DB psql -U postgres -d $AUTHDB -q -v ON_ERROR_STOP=1 -c 'DROP ROLE IF EXISTS $DBROLE;' -c \"CREATE ROLE $DBROLE LOGIN PASSWORD 'w02-test-only-db-pass';\" -c 'ALTER ROLE $DBROLE SET search_path=auth,public;' -c 'GRANT ALL ON SCHEMA public TO $DBROLE;' -c 'GRANT CREATE ON SCHEMA public TO $DBROLE;' -c 'GRANT ALL ON SCHEMA auth TO $DBROLE;'"

ssh -o ConnectTimeout=15 "$HOST" "docker rm -f $AUTH >/dev/null 2>&1 || true; docker run -d --name $AUTH --network host -e GOTRUE_DB_DRIVER=postgres -e DATABASE_URL=postgres://${DBROLE}:w02-test-only-db-pass@${DBIP}:5432/${AUTHDB}?sslmode=disable -e DB_NAMESPACE=auth -e 'PGOPTIONS=-c search_path=auth,public' -e GOTRUE_JWT_SECRET=w02-test-only-jwt-secret-not-production -e GOTRUE_JWT_EXP=3600 -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=3999 -e GOTRUE_API_EXTERNAL_URL=http://127.0.0.1:3999 -e API_EXTERNAL_URL=http://127.0.0.1:3999 -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify -e GOTRUE_SITE_URL=http://127.0.0.1:3999 -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_DISABLE_SIGNUP=false supabase/gotrue:v2.186.0" >/dev/null
for i in $(seq 1 25); do
  c=$(ssh -o ConnectTimeout=15 "$HOST" "curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:3999/health" 2>/dev/null || true)
  [ "$c" = 200 ] && break; sleep 1
done
echo "AUTH_HEALTH=$c"
[ "$c" = 200 ] || exit 4
