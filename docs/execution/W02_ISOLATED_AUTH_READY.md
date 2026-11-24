# W02 Isolated Auth — READY (non-production)

New milestone after `OWNER_REP_W02_OWNERSHIP_AUDIT.md`. This is bootstrap readiness, **not** full
W02 integration acceptance and **not** deploy.

## Boundary

| Resource | Value |
|---|---|
| Auth | dedicated GoTrue `w02-gotrue-test` container, loopback `127.0.0.1:3999` |
| Database | dedicated `w02_auth_stage`, test-only role `w02_auth`, search_path auth,public |
| Signing key | `w02-test-only-jwt-secret-not-production` (test-only, never production key) |
| Accounts | `owner.qa@w02.test`, `sd.qa@w02.test`, `other.qa@w02.test` (other-tenant control) |
| Passwords | synthetic QA only, stdin/script, never printed in chat or logs |
| Production | untouched — no account reset, no GoTrue/Kong/PostgREST production change |

## Evidence

`docs/execution/rehearsals/w02_isolated_auth.log`:
- `AUTH_HEALTH=200`
- real sessions for all three QA accounts: `SESSION … 200 real_token=True` via
  `POST /token?grant_type=password` against the isolated GoTrue (not a bypass token).

Scripts: `scripts/juara/isolated_auth_bootstrap.sh`, `isolated_auth_users.py`,
`isolated_auth_cleanup.sh` (removes only the named container/DB/role and verifies absence).

Attempted commands that failed before success (recorded honestly): missing `API_EXTERNAL_URL`
config; postgres SASL on 127.0.0.1; wrong schema search_path; grants wiped by DB recreation.
Each was corrected in the bootstrap script; no production resource was touched.

## Remaining for full W02 integration

Point a loopback app/proxy at this Auth plus an isolated JUARA PostgREST with a matching test JWT,
then exercise real JUARA routes with Owner/SD sessions, tenant separation, and screenshots.
That is the next bounded task; this checkpoint only establishes the Auth fixture.
