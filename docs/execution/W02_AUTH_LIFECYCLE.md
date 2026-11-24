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
