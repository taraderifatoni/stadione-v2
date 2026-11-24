#!/usr/bin/env bash
# Executable owned invariant receipt. Every proof = shared helper + shared seed + proof body.
# Main proof must PASS (rc0); three negative controls MUST fail with their specific marker.
# Only accepts the canonical owned disposable DB name; never touches production.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
HOST=root@31.97.49.146
CNAME=supabase-db-zurmq2lrm9hj510fmnj1seqr
source scripts/juara/w01_owned_manifest.sh
if [ "${W01_OWNED_MANIFEST:-0}" = "1" ]; then
  DB=$(w01_owned_db) || { echo NO_ACTIVE_OWNER_MANIFEST; exit 2; }
else
  DB="${1:?usage: w01_run_invariant_receipt.sh <owned-db>}"
  [[ "$DB" =~ ^w01_pos_stage_[0-9]{14}_[0-9]+$ ]] || { echo UNSAFE_DB_NAME; exit 2; }
fi
OUT=docs/execution/rehearsals/w01-invariant-receipt
mkdir -p "$OUT"
sha(){ sha256sum "$1" | awk '{print $1}'; }

{
  echo "W01 COMPLETE-STATE INVARIANT RECEIPT"
  echo "utc=$(date -u +%Y-%m-%dT%H:%M:%SZ) db=$DB actor=owned-qa no_live_provider=yes"
  echo "helper_sha256=$(sha scripts/juara/w01_snapshot_helpers.sql)"
  echo "seed_sha256=$(sha scripts/juara/w01_fixture_seed.sql)"
} > "$OUT/RECEIPT.log"

status=0
run_case(){
  local name="$1" proof="$2" expect_rc="$3" marker="$4"
  cat scripts/juara/w01_snapshot_helpers.sql scripts/juara/w01_fixture_seed.sql "$proof" > "$OUT/$name.sql"
  ssh -o BatchMode=yes -o ConnectTimeout=10 "$HOST" \
    "docker exec -i $CNAME psql -U supabase_admin -d $DB -q -v ON_ERROR_STOP=1" \
    < "$OUT/$name.sql" > "$OUT/$name.log" 2>&1
  local rc=$? marker_ok=1
  grep -qF "$marker" "$OUT/$name.log" && marker_ok=0
  printf 'case=%s rc=%s expected_rc=%s marker=%s marker_ok=%s proof_sha256=%s combined_sha256=%s\n' \
    "$name" "$rc" "$expect_rc" "$marker" "$marker_ok" \
    "$(sha "$proof")" "$(sha "$OUT/$name.sql")" >> "$OUT/RECEIPT.log"
  if [ "$rc" != "$expect_rc" ] || [ "$marker_ok" != 0 ]; then status=1; fi
}

run_case assertions            scripts/juara/w01_consistency_assertions.sql 0 W01_INVARIANT_ASSERTIONS_PASS
run_case negative_json         scripts/juara/w01_negative_json_control.sql 3 json_mutation_detected
run_case negative_delete       scripts/juara/w01_negative_delete_control.sql 3 deletion_detected
run_case negative_scalar       scripts/juara/w01_negative_scalar_control.sql 3 scalar_mutation_detected

if [ "$status" = 0 ]; then
  echo "W01_INVARIANT_RECEIPT_PASS helper catches JSON + deletion + non-JSON mutation" >> "$OUT/RECEIPT.log"
else
  echo "W01_INVARIANT_RECEIPT_FAIL" >> "$OUT/RECEIPT.log"
fi
cat "$OUT/RECEIPT.log"
exit "$status"
