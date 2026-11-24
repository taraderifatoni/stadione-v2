#!/usr/bin/env bash
# W02 isolated test Auth — reversible, non-production, test-only keys.
# Dedicated DB + GoTrue container on loopback 127.0.0.1:3999, synthetic QA users.
set -euo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
AUTHDB=w02_auth_stage
AUTH=w02-gotrue-test
DBROLE=w02_auth
SECRET=w02-test-only-jwt-secret-not-production
docker exec "$DB" psql -U postgres -d postgres -q -c "DROP DATABASE IF EXISTS $AUTHDB;" -c "CREATE DATABASE $AUTHDB;" >/dev/null
docker exec -i "$DB" psql -U postgres -d "$AUTHDB" -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS auth;
SQL
# Grants are re-applied after every DB recreation (they are database-scoped).
docker exec "$DB" psql -U postgres -d "$AUTHDB" -q -v ON_ERROR_STOP=1 \
  -c "DROP ROLE IF EXISTS $DBROLE;" \
  -c "CREATE ROLE $DBROLE LOGIN PASSWORD 'w02-test-only-db-pass';" \
  -c "ALTER ROLE $DBROLE SET search_path=auth,public;" \
  -c "GRANT ALL ON SCHEMA public TO $DBROLE;" \
  -c "GRANT CREATE ON SCHEMA public TO $DBROLE;" \
  -c "GRANT ALL ON SCHEMA auth TO $DBROLE;" >/dev/null
# DB address is the docker network IP of the DB container (host 127.0.0.1 needs different auth).
DBPW=$(docker inspect "$DB" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep '^DB_PASSWORD=' | cut -d= -f2-)
[ -n "$DBPW" ] || { echo "AUTH_DB_PASSWORD_UNAVAILABLE"; exit 3; }
docker rm -f "$AUTH" >/dev/null 2>&1 || true
docker run -d --name "$AUTH" --network host \
  -e GOTRUE_DB_DRIVER=postgres \
  -e "DATABASE_URL=postgres://${DBROLE}:w02-test-only-db-pass@172.16.2.3:5432/$AUTHDB?sslmode=disable" \
  -e DB_NAMESPACE=auth -e "PGOPTIONS=-c search_path=auth,public" \
  -e "GOTRUE_JWT_SECRET=$SECRET" -e GOTRUE_JWT_EXP=3600 \
  -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=3999 \
  -e GOTRUE_API_EXTERNAL_URL=http://127.0.0.1:3999 -e API_EXTERNAL_URL=http://127.0.0.1:3999 \
  -e GOTRUE_SITE_URL=http://127.0.0.1:3999 -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_DISABLE_SIGNUP=false \
  supabase/gotrue:v2.186.0 >/dev/null
for i in $(seq 1 25); do
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:3999/health || true)
  [ "$c" = 200 ] && break; sleep 1
done
echo "AUTH_HEALTH=$c"
[ "$c" = 200 ] || exit 4
