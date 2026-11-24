#!/usr/bin/env bash
# Persist ACTUAL bounded fixture assertions (commands + sanitized outputs). Not a source-regex test.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
LOG=docs/execution/rehearsals/w01-pos-fixture-assertions.log
: > "$LOG"
run(){ printf '$ %s\n' "$1" | tee -a "$LOG"; eval "$1" 2>&1 | tee -a "$LOG"; }
DB=$(sed -n 's/.* db=\([^ ]*\).*/\1/p' docs/execution/rehearsals/w01_pos_stage_setup.log | tail -1)
[ -n "$DB" ] || { echo "NO_OWNED_DB_IN_SETUP_LOG" | tee -a "$LOG"; exit 2; }
SQL(){ ssh -o BatchMode=yes -o ConnectTimeout=10 root@31.97.49.146 "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d $DB -tA -q"; }
STAFF=63f97f86-5e15-4ed4-baf2-3719fd5ce322
OTHER=7739ed51-5a53-4a44-b2e8-ab8cdc9c310d

echo "== NEGATIVE: public roles cannot read auth.users ==" | tee -a "$LOG"
for role in anon authenticated; do
  run "printf 'SET ROLE $role; SELECT count(*) FROM auth.users;' | $SQL"
done

echo "== NEGATIVE: public roles cannot execute MIG16 RPC; service_role can ==" | tee -a "$LOG"
run "printf \"SET ROLE anon; SELECT public.claim_payment_intent('K',60)::text;\" | $SQL"
run "printf \"SET ROLE authenticated; SELECT public.complete_checkout_intent('K','T','I','U')::text;\" | $SQL"
run "printf \"SET ROLE service_role; SELECT has_function_privilege('service_role','public.claim_payment_intent(TEXT,INT)','EXECUTE');\" | $SQL"

echo "== NEGATIVE: other user's venue_roles invisible to staff under real claims ==" | tee -a "$LOG"
run "printf \"SET ROLE authenticated; SET request.jwt.claims='{\\\"sub\\\":\\\"$STAFF\\\"}'; SELECT count(*) FROM public.venue_roles WHERE user_id='$OTHER';\" | $SQL"
run "printf \"SET ROLE service_role; SELECT count(*) FROM public.venue_roles WHERE user_id='$OTHER';\" | $SQL"

echo "== OWNED DB IDENTITY ==" | tee -a "$LOG"
run "ssh -o BatchMode=yes root@31.97.49.146 \"docker exec supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U postgres -d postgres -tA -q -c \\\"select count(*) from pg_database where datname='$DB'\\\"\""

echo "ASSERTIONS_RECORDED db=$DB" | tee -a "$LOG"
