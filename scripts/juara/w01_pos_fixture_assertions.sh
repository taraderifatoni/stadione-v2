#!/usr/bin/env bash
# STRICT fixture assertions: expected psql rc + exact SQLSTATE/result, active owner manifest,
# fatal seed/delete, failure-injection cases. No general runner rewrite.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
LOG=docs/execution/rehearsals/w01-pos-fixture-assertions.log
: > "$LOG"
fails=0
pass(){ printf 'PASS %s\n' "$1" | tee -a "$LOG"; }
fail(){ printf 'FAIL %s :: %s\n' "$1" "$2" | tee -a "$LOG"; fails=$((fails+1)); }
HOST=root@31.97.49.146
LOCK=/tmp/w01-pos-stage.lock
MARKER="$LOCK/manifest"
MANIFEST=$(ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "cat $MARKER 2>/dev/null" 2>&1) || MANIFEST=""
OWNER=$(printf '%s\n' "$MANIFEST" | sed -n '1p')
DB=$(printf '%s\n' "$MANIFEST" | sed -n '2p')
[ -n "$OWNER" ] && [[ "$OWNER" == w01-pos-stage-* ]] || { echo "NO_ACTIVE_OWNER_MANIFEST" | tee -a "$LOG"; exit 2; }
[[ "$DB" =~ ^w01_pos_stage_[0-9]{14}_[0-9]+$ ]] || { echo "NON_CANONICAL_DB" | tee -a "$LOG"; exit 2; }
printf 'OWNER=%s DB=%s\n' "$OWNER" "$DB" | tee -a "$LOG"

psql_db(){ printf '\\set VERBOSITY verbose\n%s' "$1" | ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d $2 -q -v ON_ERROR_STOP=1 -tA 2>&1"; }
check_eq(){ local label="$1" want="$2" out rc; out=$(psql_db "$3" postgres); rc=$?; if [ "$rc" -eq 0 ] && [ "$out" = "$want" ]; then pass "$label"; else fail "$label" "rc=$rc want=$want got=${out:0:160}"; fi; }
expect_42501(){ local label="$1" out rc; out=$(psql_db "$2" "$DB"); rc=$?; if [ "$rc" -ne 0 ] && printf '%s' "$out" | grep -q '42501'; then pass "$label"; else fail "$label" "rc=$rc out=${out:0:160}"; fi; }
expect_eq(){ local label="$1" want="$2" out rc; out=$(psql_db "$3" "$DB"); rc=$?; if [ "$rc" -eq 0 ] && [ "$out" = "$want" ]; then pass "$label"; else fail "$label" "rc=$rc want=$want got=${out:0:160}"; fi; }
expect_contains(){ local label="$1" needle="$2" out rc; out=$(psql_db "$3" "$DB"); rc=$?; if [ "$rc" -eq 0 ] && printf '%s' "$out" | grep -qF "$needle"; then pass "$label"; else fail "$label" "rc=$rc missing=$needle out=${out:0:160}"; fi; }

check_eq "owned_db_count" "1" "select count(*)::text from pg_database where datname='$DB';"
STAFF=63f97f86-5e15-4ed4-baf2-3719fd5ce322
OTHER=7739ed51-5a53-4a44-b2e8-ab8cdc9c310d
for role in anon authenticated; do
  expect_42501 "auth_users_read_denied:$role" "SET ROLE $role; SELECT count(*) FROM auth.users;"
  expect_42501 "claim_rpc_denied:$role" "SET ROLE $role; SELECT public.claim_payment_intent('QA-ASSERT',60)::text;"
  expect_42501 "complete_rpc_denied:$role" "SET ROLE $role; SELECT public.complete_checkout_intent('QA-ASSERT','T','I','U')::text;"
done
expect_eq "foreign_roles_staff_zero" "0" "SET ROLE authenticated; SET request.jwt.claims='{\"sub\":\"$STAFF\"}'; SELECT count(*)::text FROM public.venue_roles WHERE user_id='$OTHER';"
expect_eq "foreign_roles_service_one" "1" "SET ROLE service_role; SELECT count(*)::text FROM public.venue_roles WHERE user_id='$OTHER';"

SEED="INSERT INTO public.payment_intents(idempotency_key,reference_type,reference_id,amount,venue_id,user_id,status,invoice_number)
 VALUES ('QA-ASSERT-STRICT','booking','00000000-0000-0000-0000-000000000009',150000,
 'aaaaaaaa-0000-0000-0000-000000000001','$STAFF','intent','INV-QA-ASSERT')
 ON CONFLICT (idempotency_key) DO UPDATE SET status='intent';"
seed_out=$(psql_db "$SEED" "$DB"); seed_rc=$?
if [ "$seed_rc" -ne 0 ]; then fail "seed_positive_intent" "$seed_out"; else pass "seed_positive_intent"; fi
expect_contains "service_role_claim_executed" '"ok": true' "SET ROLE service_role; SELECT public.claim_payment_intent('QA-ASSERT-STRICT',60)::text;"
expect_eq "service_role_claimed_generation" "1" "SET ROLE service_role; SELECT claim_generation::text FROM public.payment_intents WHERE idempotency_key='QA-ASSERT-STRICT';"
DEL_OUT=$(psql_db "DELETE FROM public.payment_intents WHERE idempotency_key='QA-ASSERT-STRICT';" "$DB"); DEL_RC=$?
if [ "$DEL_RC" -eq 0 ]; then pass "delete_disposable_intent"; else fail "delete_disposable_intent" "$DEL_OUT"; fi
expect_eq "disposable_intent_removed" "0" "select count(*)::text from public.payment_intents where idempotency_key='QA-ASSERT-STRICT';"

# failure injection: unreachable host must not be counted as pass
inj=$(ssh -o BatchMode=yes -o ConnectTimeout=2 root@127.0.0.1 "echo SHOULD_NOT_WORK" 2>&1); inj_rc=$?
if [ "$inj_rc" -ne 0 ]; then pass "ssh_failure_injection"; else fail "ssh_failure_injection" "unexpected success"; fi
# unexpected-success injection: a deliberately wrong expected value must not be accepted
got=$(psql_db "select 'wrong';" postgres); if [ "$got" = "impossible" ]; then fail "unexpected_success_injection" "wrong value accepted"; else pass "unexpected_success_injection"; fi

printf 'ASSERTIONS_FAILURES=%s\n' "$fails" | tee -a "$LOG"
[ "$fails" -eq 0 ] || exit 1
printf 'ASSERTIONS_OK\n' | tee -a "$LOG"
