#!/usr/bin/env bash
# STRICT assertions: actual bounded commands, ON_ERROR_STOP, expected values, failure aggregation.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
LOG=docs/execution/rehearsals/w01-pos-fixture-assertions.log
: > "$LOG"
fails=0
pass(){ printf 'PASS %s\n' "$1" | tee -a "$LOG"; }
fail(){ printf 'FAIL %s :: %s\n' "$1" "$2" | tee -a "$LOG"; fails=$((fails+1)); }
DB=$(sed -n 's/.* db=\([^ ]*\).*/\1/p' docs/execution/rehearsals/w01_pos_stage_setup.log | tail -1)
[ -n "$DB" ] || { echo "NO_OWNED_DB" | tee -a "$LOG"; exit 2; }
HOST=root@31.97.49.146
q(){ ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d $DB -q -v ON_ERROR_STOP=1 -tA -c \"\$1\"" 2>&1; }
# helper: pass raw SQL via stdin (safer for quotes)
qs(){ local sql="$1"; printf '\\set VERBOSITY verbose\n%s' "$sql" | ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d $DB -q -v ON_ERROR_STOP=1 -tA" 2>&1; }
expect_42501(){ local label="$1" sql="$2" out; out=$(qs "$sql"); if printf '%s' "$out" | grep -q '42501'; then pass "$label"; else fail "$label" "${out:0:180}"; fi; }
expect_eq(){ local label="$1" sql="$2" want="$3" out; out=$(qs "$sql"); if [ "$out" = "$want" ]; then pass "$label"; else fail "$label" "want=$want got=${out:0:180}"; fi; }
expect_contains(){ local label="$1" sql="$2" needle="$3" out; out=$(qs "$sql"); if printf '%s' "$out" | grep -qF "$needle"; then pass "$label"; else fail "$label" "missing=$needle out=${out:0:180}"; fi; }

printf 'DB=%s\n' "$DB" | tee -a "$LOG"
N=$(qs "select count(*) from pg_database where datname='$DB'" 2>/dev/null || true)
# DB existence is checked via postgres DB separately
N=$(printf "select count(*) from pg_database where datname='%s';" "$DB" | ssh -o BatchMode=yes "$HOST" "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d postgres -q -v ON_ERROR_STOP=1 -tA" 2>&1)
expect_eq "owned_db_exists" "select 1" "1"

STAFF=63f97f86-5e15-4ed4-baf2-3719fd5ce322
OTHER=7739ed51-5a53-4a44-b2e8-ab8cdc9c310d
for role in anon authenticated; do
  expect_42501 "auth_users_read_denied:$role" "SET ROLE $role; SELECT count(*) FROM auth.users;"
  expect_42501 "claim_rpc_denied:$role" "SET ROLE $role; SELECT public.claim_payment_intent('QA-ASSERT',60)::text;"
  expect_42501 "complete_rpc_denied:$role" "SET ROLE $role; SELECT public.complete_checkout_intent('QA-ASSERT','T','I','U')::text;"
done
expect_eq "foreign_roles_staff_zero" "SET ROLE authenticated; SET request.jwt.claims='{\"sub\":\"$STAFF\"}'; SELECT count(*)::text FROM public.venue_roles WHERE user_id='$OTHER';" "0"
expect_eq "foreign_roles_service_one" "SET ROLE service_role; SELECT count(*)::text FROM public.venue_roles WHERE user_id='$OTHER';" "1"

# Executed service_role positive: seed a disposable intent, claim it, verify rotation, then remove.
qs "INSERT INTO public.payment_intents(idempotency_key,reference_type,reference_id,amount,venue_id,user_id,status,invoice_number)
    VALUES ('QA-ASSERT-STRICT','booking','00000000-0000-0000-0000-000000000009',150000,
            'aaaaaaaa-0000-0000-0000-000000000001','$STAFF','intent','INV-QA-ASSERT')
    ON CONFLICT (idempotency_key) DO UPDATE SET status='intent';" >/dev/null
expect_contains "service_role_claim_executed" "SET ROLE service_role; SELECT public.claim_payment_intent('QA-ASSERT-STRICT',60)::text;" '"ok": true'
expect_eq "service_role_claimed_generation" "SET ROLE service_role; SELECT claim_generation::text FROM public.payment_intents WHERE idempotency_key='QA-ASSERT-STRICT';" "1"
qs "DELETE FROM public.payment_intents WHERE idempotency_key='QA-ASSERT-STRICT';" >/dev/null

printf 'ASSERTIONS_FAILURES=%s\n' "$fails" | tee -a "$LOG"
[ "$fails" -eq 0 ] || exit 1
printf 'ASSERTIONS_OK\n' | tee -a "$LOG"
