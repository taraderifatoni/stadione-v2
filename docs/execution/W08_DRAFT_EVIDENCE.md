# W08 monthly projection draft — execution evidence

- Baseline commit (pre-W08): `3e1466e11acf8f8b11baa5f239a820d55239fe52`.
- W08 changes are committed on branch `feat/pod/J4/W08-monthly-pm` (commit hash = current HEAD; see report).
- Scope: pure TS module + tests + fixture runner + evidence doc. No UI, DB, provider, payment, production write. No W07 files modified.
- Runtime: Node v24.x, TZ=Asia/Jakarta.

## Files changed
- `src/lib/juara/w08/policy.ts` (validation, period helpers, amortization, role types)
- `src/lib/juara/w08/projection.ts` (numeric core)
- `src/lib/juara/w08/role-safe.ts` (role-safe serializer)
- `tests/juara/w08-smoke.test.ts`, `tests/juara/w08-core.test.ts` (15 tests)
- `scripts/juara/w08_fixture_runner.ts` (independent hardcoded fixtures)
- `docs/execution/W08_DRAFT_EVIDENCE.md`
- `docs/execution/rehearsals/w08/fixture-results.json` (runner output)

## Test suite
- Command: `TZ=Asia/Jakarta node --import ./tests/alias-register.mjs --test tests/juara/*.test.ts`
- Result: 620/620 pass, 0 fail, 0 skip.
- W08 tests: 15 (3 smoke + 12 core) pass.

## Fixture runner
- Command: `TZ=Asia/Jakarta node --import ./tests/alias-register.mjs scripts/juara/w08_fixture_runner.ts`
- Result: 19 checks = 18 passed + 1 intentionally wrong control detected as expected failure, 0 unexpected failures. Exit 0.
- Covers: cash conservation, amortization residual, SCR states (missing/zero/available), role-safe leakage, validation-before-aggregation, excluded events, unrecognized amortization.
- Output: `docs/execution/rehearsals/w08/fixture-results.json`.

## Type check
- Command: `npx tsc --noEmit`
- Result: 30 errors in 7 legacy files (draft-dto, draft-recovery, draft-write, pdf, playbook-save, provider-guard, tactics). W08 files: 0 new errors.
- Same pre-existing debt as W07 closure; not introduced by W08.

## Proposed-default semantics implemented (awaiting Owner confirmation)
1. As-of = last calendar day of month; full monthly buckets, no mid-month proration.
2. Treatment matrix as in policy.ts (FINANCING→NONE, CAPITALIZE→INVESTING+CASH_OUT, EXPENSE→OPERATING+CASH_OUT/NON_CASH, numerator requires EXPENSE/CAPITALIZE, denominator requires revenue).
3. Reject supersedes → `SUPERSEDES_UNSUPPORTED`.
4. Exclude entire outside-horizon event + derived amortization; completeness PARTIAL.
5. SCR window = horizon totals (MISSING/ZERO/NEGATIVE).

## Open items
- Owner confirmation of 5 proposed-default semantics.
- Reviewer acceptance.
- No claim of accepted; draft only.
- Visual gate: NOT APPLICABLE (pure TS/tests/docs/scripts; no rendered interface).
