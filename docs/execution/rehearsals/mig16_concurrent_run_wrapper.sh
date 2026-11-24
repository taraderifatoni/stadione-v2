#!/usr/bin/env bash
# One bounded, source-pinned owned-disposable concurrent rehearsal. No production mutation.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 1
EV=docs/execution/rehearsals
ID=$EV/mig16_concurrent_identity.log
RUNLOG=$EV/mig16_concurrent_runtime_run.log
: > "$ID"; : > "$RUNLOG"
say_id(){ printf '%s\n' "$*" | tee -a "$ID"; }
say_run(){ printf '%s\n' "$*" | tee -a "$RUNLOG"; }

say_id "SOURCE_SHA=$(git rev-parse HEAD)"
say_id "DRIVER_SHA=$(sha256sum $EV/mig16-concurrency/two_session_race.py | cut -d' ' -f1)"
say_id "RUNNER_SHA=$(sha256sum $EV/w01_mig16_rehearsal.sh | cut -d' ' -f1)"
say_id "SQL_SHA=$(sha256sum $EV/w01_mig16_assertions.sql | cut -d' ' -f1)"
PG=$(timeout 15 ssh -o BatchMode=yes -o ConnectTimeout=8 root@31.97.49.146 \
  "docker exec supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U postgres -d postgres -tA -q -c 'select version()'" 2>&1 | head -1)
say_id "PG_VERSION=$PG"

START=$(date -u +%Y-%m-%dT%H:%M:%SZ); say_id "START_UTC=$START"
timeout 300 bash $EV/w01_mig16_rehearsal.sh >> "$RUNLOG" 2>&1
RC=$?
END=$(date -u +%Y-%m-%dT%H:%M:%SZ)
say_id "END_UTC=$END"
say_id "ELAPSED_S=$(( $(date -u -d "$END" +%s) - $(date -u -d "$START" +%s) ))"
say_id "RUN_RC=$RC"
say_run "WRAPPER_RUN_RC=$RC START=$START END=$END"
exit "$RC"
