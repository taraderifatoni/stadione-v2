# W02 isolated staging foundation — endpoints & inventory (partial)

Non-production, test-only keys, reversible. Production Auth/REST/DB untouched.

| Component | Endpoint / identity | Evidence |
|---|---|---|
| GoTrue (existing QA fixture) | `127.0.0.1:3999`, health 200; synthetic owner.qa/sd.qa/other.qa sessions already verified | `rehearsals/w02_isolated_auth_lifecycle.log` |
| App DB | `w02_app_stage` on shared Postgres (logical isolation), baseline Stadione migrations 000001–000006 applied | `APP_SCHEMA_OK` (pg_cron line stripped in throwaway copy only) |
| PostgREST | `127.0.0.1:3103`, test JWT secret, schema cache loaded 27 relations; anonymous `/venues?select=id` = 200 after granting anon USAGE/SELECT | `rest=200` |
| Seed | `QA Venue` / slug `qa-venue` inserted and read back | `QA Venue` |

Commands/sanitized results were executed over SSH against the VPS; no values printed. The
`w02_app_stage` DB shares the Postgres server with production data but has its own schema and
least-privilege roles (`w02_rest` login, anon/authenticated grants) — **logical, not physical, isolation**.

Still required before visual acceptance: JUARA schema in this DB, synthetic POS staff membership +
shift/court/slot, candidate app routed to these loopback endpoints with hard no-live fallback,
real QA session login, authenticated page/API positive and cross-tenant negative controls, and
provider stub. No production credentials were requested or used.

## Expanded staging schema + QA seed (this milestone)

`w02_app_stage` rebuilt cleanly with baseline migrations 000001–000007 plus all JUARA migrations:
`STAGING_SCHEMA_OK`, 9 `juara_*` tables + 37 base tables. Synthetic QA seed applied using the
real isolated-Auth user IDs: owner.qa/sd.qa linked to `venue_roles` and `juara_club_members`,
plus QA Court/slot and an open shift (`QA_SEED_OK`). No production data touched.
Setup/migration/seed scripts and sanitized receipt persisted under rehearsals/.
Candidate app routing, authenticated journeys and screenshots remain pending.
