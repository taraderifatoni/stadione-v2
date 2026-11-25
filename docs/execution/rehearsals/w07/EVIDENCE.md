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
