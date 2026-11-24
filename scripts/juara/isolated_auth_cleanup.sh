#!/usr/bin/env bash
# Remove ONLY resources created by the W02 isolated Auth bootstrap.
set -uo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
AUTH=w02-gotrue-test
AUTHDB=w02_auth_stage
DBROLE=w02_auth
FAILS=0
docker rm -f "$AUTH" >/dev/null 2>&1 || FAILS=$((FAILS+1))
docker exec "$DB" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS $AUTHDB;" -c "DROP ROLE IF EXISTS $DBROLE;" >/dev/null 2>&1 || FAILS=$((FAILS+1))
if docker ps -a --format '{{.Names}}' | grep -qx "$AUTH"; then echo "CLEANUP_FAIL: container remains"; FAILS=$((FAILS+1)); fi
COUNT=$(docker exec "$DB" psql -U postgres -d postgres -tA -q -c "select count(*) from pg_database where datname='$AUTHDB'" 2>/dev/null)
[ "$COUNT" = "0" ] || { echo "CLEANUP_FAIL: db remains"; FAILS=$((FAILS+1)); }
if [ "$FAILS" -eq 0 ]; then echo "ISOLATED_AUTH_CLEANUP_OK"; exit 0; fi
echo "CLEANUP_ERRORS=$FAILS"; exit 1
