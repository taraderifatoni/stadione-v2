# W07 canonical reconciliation — executable contract v1

Status: implementation contract, not accounting/legal advice, provider integration, DB migration or release approval.
Policy version: `w07-money-calendar-v1`.

## Decisions that supersede the D1/D6 drafts

1. **Units:** MoneyDTO is `{ amountMinor: string, currency: "IDR", scale: 2 }`. `550000000.00 - 549999999.96 = Rp0.04 = amountMinor "4"`. The earlier `Rp4` statement is withdrawn.
2. **Cash is not revenue:** operating/investing/financing are separate. Owner funding is financing inflow, not revenue and not SCR denominator. Conservation fixture: opening 100 + operating 10 + financing 50 - outflow 20 = closing 140; revenue remains 10.
3. **Distinct scalar types:** attendance is `CountDTO`, percentages are `PercentDTO` (basis points), dates/instants/periods are not MoneyDTO. Cross-type validation is rejected.
4. **Installments:** two distinct event identities in the same month are allowed and aggregate. Duplicate event identity is rejected even if payload matches; same identity with different payload is `CONFLICTING_REPLAY`. The 50/30/20 month 1/7/10 schedule is a template example, not universal law.
5. **Rounding:** exact decimal intermediates; `ROUND_HALF_UP` at named output boundaries, negative ties away from zero; whole-rupiah cash and scale2 are versioned application policy, not universal currency law. Allocation preserves totals exactly with deterministic residual assignment.
6. **Calendar:** explicit resolved context only; half-open `[start,end)` periods; Asia/Jakarta `+07:00`; fiscal year starts July; leap and end-of-month policies are explicit. `season_label` is never inferred as authority from an arbitrary string.
7. **Assumptions:** SCR thresholds, solidarity, capitalization and proration are versioned model assumptions with `sourceLabel` and `decisionRef`; no claim of current regulatory compliance.

## Executable scope

- Pure validators/serializers for money, count, percent, date, instant, period, contract events, identity/replay and cash classification.
- Deterministic fixture runner with hardcoded expected values and per-fixture `IMPLEMENTED/PASSED/DEFERRED` status.
- Negative controls for wrong units, wrong cash classification, wrong rounding, cross-type misuse and duplicate/conflicting identity.
- No W08 engine, W09 snapshot, UI, DB migration, provider/payment call or production write.

## Open policy differences to carry forward

- Exact business meaning of each SCR numerator/denominator category remains a tagged assumption until W08.
- Season authority requires later DB integration; pure validators require an explicit resolved season id.
- Redaction/role visibility is a DTO allowlist contract here, not a security proof for a future endpoint.

## Boundary hardening (26 Nov 2026 audit)

- Event and assumption schemas are strict. Assumptions are exactly `{id, version, value, sourceLabel, decisionRef}` with nonempty provenance and finite primitive value; violation code `INVALID_ASSUMPTIONS`. Unknown event fields are `UNKNOWN_FIELD`.
- `serializeForRole` is a fresh explicit nested projection: unknown transport keys and nested canaries are dropped; restricted roles SPO/COA/SEC receive neither `amount` nor assumption `value`; unknown role throws coded `UNSUPPORTED_ROLE`.
- Canonical identity ignores top-level transport key order/extra keys, recursively sorts object keys, and preserves array order (assumptions are ordered sequences). Real amount/date changes conflict.
- Cash events require whole rupiah (`CASH_FRACTION_REJECTED`); NON_CASH/DERIVED_ONLY may retain fractional minor units. Generic money arithmetic is unchanged.
- Both allocators validate IDR/scale2 and assign residual to the last positive-weight recipient; zero-weight recipients stay zero.
- Instants preserve milliseconds exactly; sub-millisecond precision is `UNSUPPORTED_INSTANT_PRECISION`. Season context requires a nonempty string ID when present; object/blank ID is `INVALID_SEASON_CONTEXT`; missing authority is explicit null/NONE.
- Runner wrong-unit/wrong-rounding controls are harness mismatch checks, not production-validator rejection proofs. Boundary fixtures assert exact error codes.

## DTO/identity closure (26 Nov 2026 follow-up)

- MoneyDTO is exact-key `{amountMinor,currency,scale}`; unknown keys are `UNKNOWN_MONEY_FIELD`; `parseMoney` returns a fresh normalized DTO and never aliases caller input.
- `serializeForRole` validates the complete projected canonical event (after stripping unknown top-level transport keys) and throws the first explicit validation code for malformed allowed scalar/amount/assumption fields. Redaction occurs only after validation; outputs are fresh nested objects.
- `validateInstallmentIdentity` validates and normalizes every event before indexing by trimmed `eventId`; `E1` and ` E1 ` collide as `DUPLICATE_EVENT_IDENTITY` (or `CONFLICTING_REPLAY` when payload differs). Malformed input returns controlled `INVALID_EVENT` issues.
- Canonicalization preserves assumption array order; it does not sort assumptions by id.
