# W02 isolated Auth lifecycle corrections — audit `OWNER_REP_W02_ISOLATED_AUTH_AUDIT.md`

Preserved the verified runtime fixture; no blind recreation.

1. Ownership: bootstrap acquires an atomic `/tmp/w02-auth.lock` + manifest (owner, container, DB,
   role) before any mutation; foreign lock → exit 2 with zero mutation; matching owner → adoption;
   healthy fixture → preserved without recreate. Canonical fixture owner `w02-auth-fixture-1`.
2. Removed unused production `DB_PASSWORD` read. The test role `w02_auth` uses test-only
   credentials; DB endpoint is discovered via `docker inspect` (no hardcoded env dump in evidence).
3. `isolated_auth_users.py` is fail-closed: create status must be 200/422, each login must yield
   a token, `/user` email must match, wrong password must be denied; redacted output, owner/run
   identity logged, nonzero exit on any failure.
4. `isolated_auth_cleanup.sh` verifies both DB and role absence plus full container enumeration
   with strict command status; idempotent no-op when lock absent; marker retained on failure;
   refuses foreign owner. Not executed against the preserved fixture in this checkpoint.

Evidence: `docs/execution/rehearsals/w02_isolated_auth_lifecycle.log` — `AUTH_HEALTH=200`,
3× `SESSION … status=200 identity_match=True`, `NEGATIVE wrong_password status=400`,
`AUTH_VERIFY_PASS accounts=3`. An earlier strict run showed 500 because a failed bootstrap
attempt had recreated the DB without GoTrue tables; restored with the known-good bootstrap and
re-verified. No production Auth/account/key touched.

Boundary: dedicated DB shares the Postgres server (logical isolation, not a separate server).
Next: point app/proxy to isolated Auth + isolated JUARA REST, then real Owner/SD journeys.

## Audit `OWNER_REP_W02_STRICT_W01_RECOVERY_AUDIT.md`

Single shared execution lease for bootstrap/adopt/cleanup paths, acquired before any mutation and
released only by its owner via trap; foreign owner refused before creating lease; cleanup verifies
manifest owner and keeps ownership evidence until verified; main runner only releases a lock it
actually acquired (`EV_LOCK_ACQUIRED`). Tests: `AUTH_LIFECYCLE_TESTS pass=10 fail=0` (run1/run2
success + lease release, foreign refusal zero mutation, held-lease refusal, sequential retry),
`CLEANUP_TESTS pass=28 fail=0`, `ORCH_TESTS pass=9 fail=0`. Live QA fixture preserved, not recreated.

## Audit `OWNER_REP_W01_SQL_POS_W02_LEASE_AUDIT.md`

Cleanup now shares the same execution lease (safe root creation, lease before manifest read,
owner revalidation after acquisition, trap release only by owner, manifest retained until verified).
Tests continue to pass (AUTH_LIFECYCLE 10/10, CLEANUP 28/28, ORCH 9/9). No destructive rerun on the
live QA fixture; isolated app/proxy routing remains the next bounded task.

## Audit `OWNER_REP_W01_INVOICE_W02_CLEANUP_AUDIT.md`

Cleanup releases its own exec lease before removing ownership evidence; manifest is retained with
a tombstone on release failure; retry with absent manifest is a verified no-op. Bootstrap re-reads
and validates the full manifest while holding the lease. `CLEANUP_LIFECYCLE_TESTS 9/9` with a
stateful stub (success, resource removal, lease/manifest release, retry no-op, held-lease zero
mutation) plus AUTH 10/10, CLEANUP 28/28, ORCH 9/9. Live QA fixture untouched.

## Audit `OWNER_REP_W01_PREFLIGHT_W02_RELEASE_AUDIT.md`

Persistent lock root with full 5-line manifest (owner, container, DB, role, state). Ownership
state transitions `active -> released` atomically **under the lease**, and the lease is released
LAST. Absent manifest triggers real resource-absence queries under lease before a no-op;
orphan resources fail. Bootstrap validates the full manifest (including state `released`, which
requires fresh setup) under the same lease. Tests: CLEANUP_LIFECYCLE 9/9, AUTH 10/10,
CLEANUP 28/28, ORCH 9/9. Live QA fixture untouched.

## Audit `OWNER_REP_PREPARED_CHECKOUT_PERSISTENT_LOCK_AUDIT.md`

All release paths now return nonzero on lease-release failure (including released-state branch);
owner is mandatory and must match exactly; manifest must have exactly five valid fields; manifest
replacement is atomic (tmp+rename). Test `CLEANUP_LIFECYCLE 10/10` includes injected rmdir failure
on released state. AUTH/cleanup/orch suites still pass. Staging routing/login is the next milestone.

## Audit `OWNER_REP_EXACT_POS_STAGING_FOUNDATION_AUDIT.md`

Fixed actual release failure propagation (`release_lease` sets RELEASE_FAILED=1), bootstrap trap now
exits nonzero on release failure, and the regression test now injects a real exec-rmdir fault with
state-isolated seed, verifying the failure path is reached and no success marker is emitted.
`CLEANUP_LIFECYCLE 12/12`, `AUTH 10/10`. Sanitized staging setup/seed tooling persisted under
docs/execution/W02_STAGING_FOUNDATION.md and rehearsals. Next: JUARA schema + QA memberships/shift,
candidate routing, authenticated journeys and screenshots.
