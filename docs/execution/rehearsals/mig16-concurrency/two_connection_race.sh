#!/usr/bin/env bash
echo "DISABLED: true two-session race is not implemented; no database command executed" >&2
exit 2

# DISABLED — superseded by integrated serial fixture; true two-session race is unimplemented.
# DO NOT EXECUTE.
#!/usr/bin/env bash
# MIG16 TWO-CONNECTION race proof. Prepared only; NOT executed (no remote run).
# Two independent psql connections contend on the same intent with real row locks.
set -euo pipefail
DB=${W01_STAGE_DB:-?}
: "${DB:?disposable rehearsal DB required}"
fail(){ echo "RACE_FAIL $*"; exit 1; }

# Session A: acquire lease, hold row lock for a bounded barrier, then try late completion.
psql -v ON_ERROR_STOP=1 -d "$DB" <<'SQL' >/dev/null &
BEGIN;
SELECT public.claim_payment_intent('PAY-RACE2', 2) \gset a_
SELECT pg_advisory_xact_lock(hashtext('mig16-race'));
SELECT pg_sleep(1.5);
SELECT public.complete_checkout_intent('PAY-RACE2', :'a_claim'::jsonb->>'claim_token',
  :'a_claim'::jsonb->>'invoice', 'https://staging/late-A') \gset late_
\echo RACE_A_COMPLETE
ROLLBACK;
SQL
A=$!

# Wait until A holds the advisory barrier, then B acquires after expiry and completes.
for i in $(seq 1 20); do
  held=$(psql -tA -q -d "$DB" -c "select count(*) from pg_locks where locktype='advisory' and granted" 2>/dev/null || echo 0)
  [ "$held" != "0" ] && break; sleep 0.1
done
psql -v ON_ERROR_STOP=1 -d "$DB" <<'SQL'
BEGIN;
SELECT public.claim_payment_intent('PAY-RACE2', 2) \gset b_
SELECT public.complete_checkout_intent('PAY-RACE2', :'b_claim'::jsonb->>'claim_token',
  :'b_claim'::jsonb->>'invoice', 'https://staging/winner-B');
COMMIT;
SQL
wait "$A" || fail "session A failed"
echo MIG16_TWO_CONNECTION_RACE_OK
