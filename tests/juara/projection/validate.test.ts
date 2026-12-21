import test from "node:test"
import assert from "node:assert/strict"
import { validateProjectionInput } from "../../../src/lib/juara/projection/validate.ts"
import { rejectSupersedes } from "../../../src/lib/juara/projection/supersede.ts"
import {
  MODEL_VERSION,
  POLICY_VERSION,
  TREAT_EXPENSE,
  TREAT_NONE,
  makeEvent,
  makeInput,
  money,
  treatCapitalize,
} from "./fixtures/projection-fixtures.ts"

type Issue = { code: string; path: string; message: string }

function expectOk(input: unknown) {
  const res = validateProjectionInput(input)
  if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res.issues)}`)
  return res.input
}

function expectIssues(input: unknown): Issue[] {
  const res = validateProjectionInput(input)
  if (res.ok) throw new Error("expected validation failure, got ok")
  return res.issues
}

function expectCode(input: unknown, code: string) {
  const issues = expectIssues(input)
  assert.ok(
    issues.some((i) => i.code === code),
    `expected ${code}, got ${JSON.stringify(issues)}`
  )
  return issues
}

test("validate: valid input accepted and normalized event list is fresh", () => {
  const raw = makeInput()
  const validated = expectOk(raw)
  assert.equal(validated.clubId, "CLUB-1")
  assert.equal(validated.seasonId, "SEASON-1")
  assert.equal(validated.asOfDate, "2026-07-31")
  assert.equal(validated.startPeriod, "2026-07")
  assert.equal(validated.openingCash.amountMinor, "500000")
  assert.equal(validated.events.length, 1)
  assert.notEqual(validated.openingCash, raw.openingCash)
  assert.notEqual(validated.events[0], raw.events[0])
})

test("validate: non-object / unknown keys / missing required fields are INVALID_SCHEMA", () => {
  expectCode(null, "INVALID_SCHEMA")
  expectCode([], "INVALID_SCHEMA")
  expectCode("input", "INVALID_SCHEMA")
  expectCode(makeInput({ overrides: { unexpected: true } }), "INVALID_SCHEMA")
  expectCode(makeInput({ overrides: { policyVersion: undefined } }), "INVALID_SCHEMA")
  expectCode(makeInput({ overrides: { clubId: "" } }), "INVALID_SCHEMA")
  expectCode(makeInput({ overrides: { seasonId: 123 } }), "INVALID_SCHEMA")
})

test("validate: unsupported policy and model versions fail explicitly", () => {
  expectCode(makeInput({ overrides: { policyVersion: "w08-monthly-projection-v0" } }), "UNSUPPORTED_POLICY_VERSION")
  expectCode(makeInput({ overrides: { modelVersion: "w08-monthly-model-v0" } }), "UNSUPPORTED_MODEL_VERSION")
  expectCode(
    makeInput({
      overrides: {
        modelPolicy: {
          modelVersion: "w08-monthly-model-v0",
          costTreatments: { E1: TREAT_EXPENSE },
          scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
        },
      },
    }),
    "UNSUPPORTED_MODEL_VERSION"
  )
})

test("validate: as-of must be a strict date ending on the last calendar day of a month", () => {
  expectCode(makeInput({ asOfDate: "2026-07-15" }), "INVALID_AS_OF_MONTH_END")
  expectCode(makeInput({ asOfDate: "2026-02-29" }), "INVALID_AS_OF_MONTH_END")
  expectCode(makeInput({ asOfDate: "2026-13-31" }), "INVALID_AS_OF_MONTH_END")
  expectCode(makeInput({ asOfDate: "2026-07" }), "INVALID_AS_OF_MONTH_END")
  expectCode(makeInput({ overrides: { asOfDate: null } }), "INVALID_SCHEMA")
  expectCode(makeInput({ overrides: { asOfDate: undefined } }), "INVALID_SCHEMA")

  assert.doesNotThrow(() => expectOk(makeInput({ asOfDate: "2028-02-29" })))
  assert.doesNotThrow(() => expectOk(makeInput({ asOfDate: "2026-02-28", startPeriod: "2026-02" })))
})

test("validate: horizon must be ordered, >=1 month, and <=120 months", () => {
  expectCode(makeInput({ startPeriod: "2026-13" }), "INVALID_HORIZON")
  expectCode(makeInput({ startPeriod: "2026-08", asOfDate: "2026-07-31" }), "INVALID_HORIZON")
  expectCode(makeInput({ startPeriod: "2026-07", asOfDate: "2026-06-30" }), "INVALID_HORIZON")
  expectCode(makeInput({ overrides: { startPeriod: undefined } }), "INVALID_SCHEMA")
  expectCode(makeInput({ startPeriod: "2015-12", asOfDate: "2025-12-31", events: [] }), "INVALID_HORIZON")
  assert.doesNotThrow(() =>
    expectOk(makeInput({ startPeriod: "2016-01", asOfDate: "2025-12-31", events: [] }))
  )
})

test("validate: opening cash must be an exact MoneyDTO", () => {
  for (const bad of [
    null,
    money("01"),
    { amountMinor: "100", currency: "USD", scale: 2 },
    { amountMinor: "100", currency: "IDR", scale: 3 },
    { amountMinor: "100", currency: "IDR", scale: 2, extra: true },
    { amountMinor: 100, currency: "IDR", scale: 2 },
  ]) {
    expectCode(makeInput({ openingCash: bad }), "INVALID_SCHEMA")
  }
})

test("validate: W07 event schema failures are INVALID_SCHEMA and FINANCING revenue/denom is INVALID_SCR_POLICY", () => {
  expectCode(makeInput({ events: [makeEvent({ sourceLabel: "" })] }), "INVALID_SCHEMA")
  expectCode(makeInput({ events: [makeEvent({ effectiveDate: "2026-02-30" })] }), "INVALID_SCHEMA")
  expectCode(makeInput({ events: [makeEvent({ amount: money("150") })] }), "INVALID_SCHEMA")
  expectCode(makeInput({ events: [makeEvent({ assumptions: "bad" })] }), "INVALID_SCHEMA")
  expectCode(
    makeInput({
      events: [makeEvent({ cashClass: "FINANCING", flowKind: "CASH_IN", revenue: true })],
      costTreatments: { E1: TREAT_NONE },
    }),
    "INVALID_SCR_POLICY"
  )
  expectCode(
    makeInput({
      events: [
        makeEvent({
          cashClass: "FINANCING",
          flowKind: "CASH_IN",
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { E1: TREAT_NONE },
    }),
    "INVALID_SCR_POLICY"
  )
})

test("validate: resolved fiscal context is explicit and season context mismatches are CROSS_CONTEXT_EVENT", () => {
  expectCode(makeInput({ overrides: { resolvedContext: undefined } }), "INVALID_SCHEMA")
  expectCode(makeInput({ resolvedContext: { fiscalYearStartMonth: 1 } }), "INVALID_SCHEMA")
  expectCode(makeInput({ resolvedContext: { fiscalYearStartMonth: 7, extra: true } }), "INVALID_SCHEMA")
  expectCode(
    makeInput({ resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: "OTHER" } }),
    "CROSS_CONTEXT_EVENT"
  )
  assert.doesNotThrow(() =>
    expectOk(makeInput({ resolvedContext: { fiscalYearStartMonth: 7, resolvedSeasonId: "SEASON-1" } }))
  )
})

test("validate: event club/season must match the requested context", () => {
  expectCode(makeInput({ events: [makeEvent({ clubId: "CLUB-2" })] }), "CROSS_CONTEXT_EVENT")
  expectCode(makeInput({ events: [makeEvent({ seasonId: "SEASON-2" })] }), "CROSS_CONTEXT_EVENT")
})

test("validate: duplicate and conflicting identities are rejected with explicit codes", () => {
  const dup = makeInput({
    events: [makeEvent(), makeEvent()],
    costTreatments: { E1: TREAT_EXPENSE },
  })
  expectCode(dup, "DUPLICATE_IDENTITY")

  const conflict = makeInput({
    events: [makeEvent(), makeEvent({ amount: money("200000") })],
    costTreatments: { E1: TREAT_EXPENSE },
  })
  expectCode(conflict, "CONFLICTING_IDENTITY")
})

test("validate: any supersedes link is rejected SUPERSEDES_UNSUPPORTED in v1", () => {
  expectCode(makeInput({ events: [makeEvent({ supersedes: "E0" })] }), "SUPERSEDES_UNSUPPORTED")
  const two = makeInput({
    events: [
      makeEvent({ eventId: "A", effectiveDate: "2026-07-01" }),
      makeEvent({ eventId: "B", effectiveDate: "2026-07-02", supersedes: "A" }),
    ],
    costTreatments: { A: TREAT_EXPENSE, B: TREAT_EXPENSE },
  })
  expectCode(two, "SUPERSEDES_UNSUPPORTED")

  const issues = rejectSupersedes([
    { eventId: "A", supersedes: "X" } as any,
    { eventId: "B" } as any,
  ])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "SUPERSEDES_UNSUPPORTED")
  assert.deepEqual(rejectSupersedes([{ eventId: "B" } as any]), [])
})

test("validate: costTreatments covers exactly the normalized event IDs", () => {
  expectCode(makeInput({ events: [makeEvent()], costTreatments: {} }), "UNKNOWN_TREATMENT")
  expectCode(
    makeInput({ events: [makeEvent()], costTreatments: { E1: TREAT_EXPENSE, E9: TREAT_NONE } }),
    "UNKNOWN_TREATMENT"
  )
  expectCode(
    makeInput({ events: [makeEvent()], costTreatments: { E1: { kind: "DEPRECIATE" } } }),
    "UNKNOWN_TREATMENT"
  )
})

test("validate: malformed treatment and schedule schemas are INVALID_SCHEMA", () => {
  const badTreatments: unknown[] = [
    null,
    { kind: "NONE", extra: true },
    { kind: "EXPENSE" },
    { kind: "EXPENSE", recognition: "DEFERRED" },
    { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH", extra: true },
    { kind: "CAPITALIZE" },
    { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3 } },
    treatCapitalize("2026-07", 3, "ROUND_NEAREST"),
    treatCapitalize("2026-13", 3),
    treatCapitalize("2026-07", 0),
    treatCapitalize("2026-07", -1),
    treatCapitalize("2026-07", 1.5),
    {
      kind: "CAPITALIZE",
      schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST", extra: 1 },
    },
  ]
  for (const bad of badTreatments) {
    expectCode(makeInput({ events: [makeEvent()], costTreatments: { E1: bad } }), "INVALID_SCHEMA")
  }
  expectCode(makeInput({ overrides: { modelPolicy: { modelVersion: MODEL_VERSION } } }), "INVALID_SCHEMA")
  expectCode(
    makeInput({
      modelPolicy: {
        modelVersion: MODEL_VERSION,
        costTreatments: [],
        scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
      },
    }),
    "INVALID_SCHEMA"
  )
})

test("validate: treatment matrix constraints (FINANCING / CAPITALIZE / EXPENSE / flags)", () => {
  const financingEvent = makeEvent({ cashClass: "FINANCING", flowKind: "CASH_IN", amount: money("100000") })

  expectCode(
    makeInput({ events: [financingEvent], costTreatments: { E1: TREAT_EXPENSE } }),
    "INVALID_TREATMENT_MATRIX"
  )
  assert.doesNotThrow(() =>
    expectOk(makeInput({ events: [financingEvent], costTreatments: { E1: TREAT_NONE } }))
  )
  expectCode(
    makeInput({
      events: [makeEvent({ cashClass: "FINANCING", flowKind: "CASH_IN", scrNumerator: true })],
      costTreatments: { E1: TREAT_NONE },
    }),
    "INVALID_SCR_POLICY"
  )

  const capexEvent = makeEvent({
    cashClass: "INVESTING",
    flowKind: "CASH_OUT",
    amount: money("100000"),
  })
  const capexTreatment = { E1: treatCapitalize("2026-07", 3) }
  assert.doesNotThrow(() => expectOk(makeInput({ events: [capexEvent], costTreatments: capexTreatment })))

  for (const wrongClass of [
    { cashClass: "OPERATING", flowKind: "CASH_OUT" },
    { cashClass: "INVESTING", flowKind: "CASH_IN" },
    { cashClass: "INVESTING", flowKind: "NON_CASH" },
  ]) {
    expectCode(
      makeInput({
        events: [makeEvent({ ...wrongClass })],
        costTreatments: capexTreatment,
      }),
      "INVALID_TREATMENT_MATRIX"
    )
  }
  expectCode(
    makeInput({
      events: [makeEvent({ cashClass: "INVESTING", flowKind: "CASH_OUT", revenue: true })],
      costTreatments: capexTreatment,
    }),
    "INVALID_TREATMENT_MATRIX"
  )
  expectCode(
    makeInput({
      events: [
        makeEvent({
          cashClass: "INVESTING",
          flowKind: "CASH_OUT",
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: capexTreatment,
    }),
    "INVALID_TREATMENT_MATRIX"
  )

  expectCode(
    makeInput({
      events: [makeEvent({ cashClass: "INVESTING", flowKind: "CASH_OUT" })],
      costTreatments: { E1: TREAT_EXPENSE },
    }),
    "INVALID_TREATMENT_MATRIX"
  )
  expectCode(
    makeInput({
      events: [makeEvent({ cashClass: "OPERATING", flowKind: "CASH_IN" })],
      costTreatments: { E1: TREAT_EXPENSE },
    }),
    "INVALID_TREATMENT_MATRIX"
  )
  assert.doesNotThrow(() =>
    expectOk(
      makeInput({
        events: [makeEvent({ cashClass: "OPERATING", flowKind: "NON_CASH" })],
        costTreatments: { E1: TREAT_EXPENSE },
      })
    )
  )

  expectCode(
    makeInput({
      events: [makeEvent({ scrNumerator: true })],
      costTreatments: { E1: TREAT_NONE },
    }),
    "INVALID_SCR_POLICY"
  )
  expectCode(
    makeInput({
      events: [makeEvent({ revenue: false, scrDenominator: true })],
      costTreatments: { E1: TREAT_NONE },
    }),
    "INVALID_SCR_POLICY"
  )
  assert.doesNotThrow(() =>
    expectOk(
      makeInput({
        events: [makeEvent({ revenue: true, scrDenominator: true })],
        costTreatments: { E1: TREAT_NONE },
      })
    )
  )
  assert.doesNotThrow(() =>
    expectOk(makeInput({ events: [makeEvent({ scrNumerator: true })], costTreatments: { E1: TREAT_EXPENSE } }))
  )
  assert.doesNotThrow(() =>
    expectOk(
      makeInput({
        events: [makeEvent({ cashClass: "INVESTING", flowKind: "CASH_OUT", scrNumerator: true })],
        costTreatments: capexTreatment,
      })
    )
  )
})

test("validate: CAPITALIZE schedule may not begin before the horizon (no opening NBV)", () => {
  expectCode(
    makeInput({
      startPeriod: "2026-08",
      asOfDate: "2026-08-31",
      events: [
        makeEvent({
          cashClass: "INVESTING",
          flowKind: "CASH_OUT",
          effectiveDate: "2026-08-10",
        }),
      ],
      costTreatments: { E1: treatCapitalize("2026-07", 2) },
    }),
    "NO_OPENING_NBV"
  )
  assert.doesNotThrow(() =>
    expectOk(
      makeInput({
        startPeriod: "2026-08",
        asOfDate: "2026-08-31",
        events: [
          makeEvent({
            cashClass: "INVESTING",
            flowKind: "CASH_OUT",
            effectiveDate: "2026-08-10",
          }),
        ],
        costTreatments: { E1: treatCapitalize("2026-08", 2) },
      })
    )
  )
})

test("validate: SCR thresholds policy issues are INVALID_SCR_POLICY", () => {
  for (const bad of [
    { greenMax: 7000, yellowMax: 6500 },
    { greenMax: 5800, yellowMax: 6501.5 },
    { greenMax: 5800, yellowMax: 6500, legalComplianceClaim: true },
  ]) {
    expectCode(makeInput({ scrThresholdsBps: bad }), "INVALID_SCR_POLICY")
  }
})

test("validate: does not mutate caller input on success or failure", () => {
  const good = makeInput()
  const goodBefore = JSON.stringify(good)
  expectOk(good)
  assert.equal(JSON.stringify(good), goodBefore)

  const bad = makeInput({ events: [makeEvent({ clubId: "OTHER" })] })
  const badBefore = JSON.stringify(bad)
  expectIssues(bad)
  assert.equal(JSON.stringify(bad), badBefore)
})

test("validate: public version constants match specification", () => {
  assert.equal(POLICY_VERSION, "w08-monthly-projection-v1")
  assert.equal(MODEL_VERSION, "w08-monthly-model-v1")
})
