#!/usr/bin/env bash
set -euo pipefail
DB=supabase-db-zurmq2lrm9hj510fmnj1seqr
STAGE=w01_rehearsal4
docker exec "$DB" psql -U postgres -d postgres -q -c "DROP DATABASE IF EXISTS $STAGE;" -c "CREATE DATABASE $STAGE;" >/dev/null
docker exec -i "$DB" psql -U postgres -d "$STAGE" -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
SQL
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000013_payment_refund_finalize.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql; do
  docker cp "/tmp/w01mig/$f" "$DB:/tmp/_r.sql" >/dev/null
  TX=""; case "$f" in 20260730000001*) ;; *) TX="";; esac
  docker exec "$DB" psql -U postgres -d "$STAGE" -q -v ON_ERROR_STOP=1 $TX -f /tmp/_r.sql >/dev/null || { echo "FAIL $f"; exit 1; }
done
echo MIG15_OK
