# W07 executable contract/fixtures — execution evidence

- App source: `381c94cecfef69007c69d1a64f4be96f660277e5`; evidence HEAD `e918fec`; tree `616afa3d…`.
- Build: `rq77HAeJLlF0F0EzS3IZE`; canonical digest `d469b0e19bb44c3d427a22ec66e633e61e113183446656c0a9ee95c0d263c57c` (1183 files); verifier PASS.
- Runtime: Node v24.16.0, Bun 1.4.0, TZ=Asia/Jakarta.
- Full suite: `TZ=Asia/Jakarta node --import ./tests/alias-register.mjs --test tests/juara/*.test.ts` → exit 0, 328/328 pass, zero fail/skip.
- D1 pure helper tests: 9/9 pass. D6 independent adversarial fixtures: 27/27 pass; `expected-fixtures.json` now records all 27 IMPLEMENTED+PASSED, zero DEFERRED.
- Fixture runner: `TZ=Asia/Jakarta node --import ./tests/alias-register.mjs scripts/juara/w07_fixture_runner.ts` → exit 0; 18 checks = 16 passed + 2 intentionally wrong controls detected as expected failures, zero unexpected failures. Detailed expected/observed values are in `fixture-results.json`.
- Negative controls: wrong unit `400` vs expected `4`, wrong negative rounding `-100000` vs `-100001`, and financing-as-revenue are explicitly detected/rejected.
- D1 isolated commit `377d3d68` and D6 isolated commit `2baf6d23` were integrated by PM; both free `opencode-go/hy4-flash-free`.
- Scope: pure DTO validators/serializers and deterministic fixtures only. No UI, DB migration, provider/payment call, production write, W08 engine or W09 snapshot. Visual gate: NOT APPLICABLE (changed files are pure TS/tests/docs/scripts; no rendered interface changed).
- Open: reviewer acceptance, provider sandbox/idempotency, named human incident owner, production verification/release.

## Boundary hardening addendum (26 Nov 2026)

- App `fd3694537ba6aac91c7f00bc58268f2df7a1b686`; evidence `2daf017`; build `U7GLiy4BCKodD3jvzekM_`; digest `a17b1cb354b917cc627ddc9f6bfd655fb7dd7cc4d059358cb6e305e197b97165` (1183 files), verifier PASS.
- Full suite 357/357 pass, zero fail/skip. D6 boundary suite 25/25 pass. Fixture runner exit0: 26 checks = 24 passed + 2 intentionally wrong harness controls detected, zero unexpected failures.
- Strict nested assumption/event schema, fresh role projection, canonical recursive key order with ordered arrays, allocator currency/scale and last-positive residual, whole-rupiah cash policy, millisecond precision and explicit season context are now executable.
- Error-code assertions are explicit (`INVALID_ASSUMPTIONS`, `UNKNOWN_FIELD`, `UNSUPPORTED_ROLE`, `CASH_FRACTION_REJECTED`, `UNSUPPORTED_CURRENCY`, `UNSUPPORTED_SCALE`, `INVALID_WEIGHT_SUM`, `UNSUPPORTED_INSTANT_PRECISION`, `INVALID_SEASON_CONTEXT`).
- Runner wrong-unit/wrong-rounding controls are labelled harness mismatches, not production-validator rejection proof. D6's 27 original fixtures and 25 boundary fixtures are counted separately; no claim that all 55 draft cases passed.
- D1 boundary commit `04479eab` and D6 boundary commit `8870494` integrated by PM; both free `opencode-go/hy4-flash-free`.
- No UI changed; visual gate remains NOT APPLICABLE. No DB/provider/payment/production/W08 integration.

## DTO/identity closure addendum (26 Nov 2026)

- App `ebf74ae1b4cd8c706ce0a5dd2c00e74d3cf67bf8`; tree `a06bad4862a2c4d0a9a5994857f3b1941417d5a6`; build `PUQ3-bs7B6xQ84l3xU1tH`; digest `f5ed4f595f59438ef5260acc6e60c885057cb906dccb9bb8ff1acc8418fa7097` (1183 files), verifier PASS.
- Full suite 605/605 pass, zero fail/skip. D6 DTO/identity matrix 245/245 pass. Fixture runner exit0: 30 checks = 28 passed + 2 intentionally wrong harness controls detected, zero unexpected failures.
- Exact-key MoneyDTO rejects unknown/nested ciphertext fields with `UNKNOWN_MONEY_FIELD`; `parseMoney` and validated events are fresh and caller-mutation isolated. Authorized roles receive only the clean three-key amount.
- `serializeForRole` validates the complete canonical event after stripping unknown top-level transport keys, then emits a fresh nested role projection. Object/array injection in every allowed scalar field is rejected with explicit codes; unsupported-role denial remains.
- `validateInstallmentIdentity` validates/normalizes before indexing; `E1` and ` E1 ` produce `DUPLICATE_EVENT_IDENTITY`, changed normalized payload produces `CONFLICTING_REPLAY`, and malformed entries return controlled `INVALID_EVENT` issues.
- Runnable repro-after: `TZ=Asia/Jakarta node --import ./tests/alias-register.mjs scripts/juara/w07_dto_repro_after.ts`; receipt `dto-repro-after.log`. It covers all three remaining audit repros plus alias/freshness and normalized identity controls without logging canary values.
- Mutation check: disabling the MoneyDTO unknown-key rejection made DT-MON-01..04 fail 4/4; restoring the source byte-for-byte returned 4/4 pass.
- Type-check caveat: full `tsc --noEmit` remains exit2 with 30 existing `draft-dto`/`draft-recovery` test typing errors outside W07; W07 and the new repro script have zero errors. Full log: `dto-tsc.log`.
- D1 closure commit `4df37e4`; D6 fixture commits `dc05ceb` and correction `07dd4ec`; PM integration `ebf74ae`. All used free `opencode-go/hy4-flash-free`.
- No UI changed; visual gate remains NOT APPLICABLE. No DB/provider/payment/production/W08 integration. W05/W06 and previously accepted W07 findings remain frozen.
