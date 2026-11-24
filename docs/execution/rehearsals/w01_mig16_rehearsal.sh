#!/usr/bin/env bash
# W01 MIG16 real-PostgreSQL rehearsal. Run when the owned VPS is reachable; never touches production DB.
set -euo pipefail
HOST=${W01_DB_HOST:-root@31.97.49.146}
MIGDIR=${W01_MIGDIR:-/tmp/w01mig}
STAGE=${W01_STAGE:-w01_mig16_stage}
ssh -o BatchMode=yes -o ConnectTimeout=8 "$HOST" "true" || { echo "MIG16_SSH_BLOCKED rc=$?"; exit 124; }
ssh -o ConnectTimeout=15 "$HOST" "docker exec supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U postgres -d postgres -q -c \"DROP DATABASE IF EXISTS $STAGE;\" -c \"CREATE DATABASE $STAGE;\""
for f in 20260730000001_foundation.sql 20260730000002_booking.sql 20260730000003_booking_advanced.sql 20260730000004_platform.sql 20260730000005_pos.sql 20260730000006_membership.sql 20260730000012_payment_webhook_events.sql 20260730000014_payment_settlement_and_claim.sql 20260730000015_prepare_checkout.sql 20260730000016_claim_token_fencing.sql; do
  ssh -o ConnectTimeout=15 "$HOST" "docker cp $MIGDIR/$f supabase-db-zurmq2lrm9hj510fmnj1seqr:/tmp/_m.sql >/dev/null"
  ssh -o ConnectTimeout=15 "$HOST" "docker exec supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U postgres -d $STAGE -q -v ON_ERROR_STOP=1 -f /tmp/_m.sql" >/dev/null
done
echo MIG16_SCHEMA_OK
ssh -o ConnectTimeout=15 "$HOST" "docker cp /tmp/w01-mig16-assert.sql supabase-db-zurmq2lrm9hj510fmnj1seqr:/tmp/a16.sql >/dev/null"
ssh -o ConnectTimeout=15 "$HOST" "docker exec supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U postgres -d $STAGE -q -v ON_ERROR_STOP=1 -f /tmp/a16.sql"
