import test from "node:test"
import assert from "node:assert/strict"
import {
  guardIncludedEventsWithinHorizon,
  projectMonthly,
  projectMonthlyCore,
} from "../../../src/lib/juara/projection/project.ts"
import { projectForRole } from "../../../src/lib/juara/projection/role-safe.ts"
import {
  MODEL_VERSION,
  POLICY_VERSION,
  TREAT_EXPENSE,
  TREAT_NONE,
  makeEvent,
  makeInput,
  money,
} from "./fixtures/projection-fixtures.ts"

function coreOk(input: unknown) {
  const res = projectMonthlyCore(input)
  if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res.issues)}`)
  return res.output
}

const RICH_INPUT = () =>
  makeInput({
    events: [
      makeEvent({
        eventId: "E1",
        effectiveDate: "2026-07-15",
        flowKind: "CASH_OUT",
        amount: money("100000"),
      }),
      makeEvent({
        eventId: "E2",
        effectiveDate: "2026-09-10",
        flowKind: "CASH_IN",
        amount: money("50000"),
      }),
    ],
    costTreatments: { E1: TREAT_EXPENSE, E2: TREAT_NONE },
    startPeriod: "2026-07",
    asOfDate: "2026-07-31",
    openingCash: money("0"),
  })

test("role-safe: OWN/CEO/FIN receive the full numeric projection", () => {
  for (const role of ["OWN", "CEO", "FIN"] as const) {
    const res = projectMonthly(RICH_INPUT(), role)
    assert.equal(res.ok, true)
    if (!res.ok) continue
    assert.deepEqual(Object.keys(res.output).sort(), ["projection", "role"])
    assert.equal(res.output.role, role)
    if ("projection" in res.output) {
      assert.equal(res.output.projection.periods.length, 1)
      assert.equal(res.output.projection.totals.totalOutflow.amountMinor, "100000")
      assert.equal(res.output.projection.completeness.status, "PARTIAL")
    }
  }
})

test("role-safe: SPO/COA/SEC receive exactly the restricted allowlist, no amounts/SCR/events/sources", () => {
  for (const role of ["SPO", "COA", "SEC"] as const) {
    const res = projectMonthly(RICH_INPUT(), role)
    assert.equal(res.ok, true)
    if (!res.ok) continue
    assert.deepEqual(Object.keys(res.output).sort(), [
      "clubId",
      "completenessStatus",
      "modelVersion",
      "periodCount",
      "policyVersion",
      "role",
      "seasonId",
      "unavailableFieldNames",
    ])
    assert.deepEqual(res.output, {
      role,
      policyVersion: POLICY_VERSION,
      modelVersion: MODEL_VERSION,
      clubId: "CLUB-1",
      seasonId: "SEASON-1",
      periodCount: 1,
      completenessStatus: "PARTIAL",
      unavailableFieldNames: ["scrDenominator"],
    })
    const serialized = JSON.stringify(res.output)
    assert.equal(serialized.includes("amountMinor"), false)
    assert.equal(serialized.includes("E1"), false)
    assert.equal(serialized.includes("eventId"), false)
    assert.equal(serialized.includes("sourceRef"), false)
    assert.equal("projection" in res.output, false)
    assert.equal("scr" in res.output, false)
  }
})

test("role-safe: restricted unavailableFieldNames is empty when SCR is available", () => {
  const res = projectMonthly(
    makeInput({
      events: [
        makeEvent({
          eventId: "D",
          effectiveDate: "2026-07-05",
          flowKind: "CASH_IN",
          amount: money("100000"),
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { D: TREAT_NONE },
      openingCash: money("0"),
    }),
    "SPO"
  )
  assert.equal(res.ok, true)
  if (res.ok && "unavailableFieldNames" in res.output) {
    assert.deepEqual(res.output.unavailableFieldNames, [])
    assert.equal(res.output.completenessStatus, "COMPLETE")
  }
})

test("role-safe: unknown or missing role returns UNSUPPORTED_ROLE", () => {
  const input = RICH_INPUT()
  for (const role of ["ADMIN", "ROOT", "own", "", undefined, null, 7]) {
    const res = projectMonthly(input, role as any)
    assert.equal(res.ok, false, String(role))
    if (!res.ok) {
      assert.ok(res.issues.some((i) => i.code === "UNSUPPORTED_ROLE"), JSON.stringify(res.issues))
    }
  }
  const core = coreOk(input)
  const direct = projectForRole(core, "ADMIN")
  assert.equal(direct.ok, false)
  if (!direct.ok) assert.equal(direct.issues[0].code, "UNSUPPORTED_ROLE")
})

test("project: determinism — repeated projections are deeply equal and fresh", () => {
  const out1 = coreOk(RICH_INPUT())
  const out2 = coreOk(RICH_INPUT())
  assert.deepEqual(out1, out2)
  assert.notEqual(out1, out2)
  assert.notEqual(out1.periods[0], out2.periods[0])
  assert.notEqual(out1.periods[0].closingCash, out2.periods[0].closingCash)
  assert.notEqual(out1.scr, out2.scr)
})

test("project: caller mutation of input after projection does not alter output; output fields are not shared", () => {
  const input = RICH_INPUT()
  const snapshot = JSON.stringify(input)
  const out = coreOk(input)
  assert.equal(JSON.stringify(input), snapshot, "projection must not mutate input")

  input.openingCash.amountMinor = "999999"
  input.events[0].amount.amountMinor = "777777"
  input.events[0].effectiveDate = "2027-01-01"
  assert.equal(out.openingCash.amountMinor, "0")
  assert.equal(out.periods[0].openingCash.amountMinor, "0")
  assert.equal(out.periods[0].operatingOutflow.amountMinor, "100000")
  assert.equal(out.periods[0].closingCash.amountMinor, "-100000")
  assert.equal(out.completeness.includedEventIds.includes("E1"), true)

  // Output money objects are independent from each other.
  out.periods[0].openingCash.amountMinor = "555"
  assert.equal(out.openingCash.amountMinor, "0")
  assert.equal(out.periods[0].closingCash.amountMinor, "-100000")
  const amort = out.periods[0].contributions.find((c) => c.component === "CASH_OUT")
  assert.equal(amort?.amount.amountMinor, "100000")
})

test("validate/project: malformed inputs return controlled issues, never throw", () => {
  const malformed: unknown[] = [
    null,
    undefined,
    0,
    "",
    [],
    "x",
    { events: [null] },
    { policyVersion: POLICY_VERSION, events: "nope" },
    makeInput({ events: [makeEvent({ amount: { amountMinor: { nested: true } } })] }),
    makeInput({ events: [makeEvent({ eventId: { nested: true } })] }),
    makeInput({ overrides: { modelPolicy: "bad" } }),
  ]
  for (const raw of malformed) {
    let res: ReturnType<typeof projectMonthlyCore> | undefined
    assert.doesNotThrow(() => {
      res = projectMonthlyCore(raw)
    })
    assert.equal(res?.ok, false)
    if (res && !res.ok) assert.ok(res.issues.length > 0)
  }
})

test("guard: out-of-horizon events forced into the included list are blocked OUT_OF_HORIZON_INCLUDED", () => {
  const inside = makeEvent({ eventId: "I", effectiveDate: "2026-07-31" })
  const after = makeEvent({ eventId: "A", effectiveDate: "2026-08-01" })
  const before = makeEvent({ eventId: "B", effectiveDate: "2026-06-30" })

  assert.deepEqual(guardIncludedEventsWithinHorizon([inside as any], "2026-07", "2026-07-31"), [])
  const issues = guardIncludedEventsWithinHorizon(
    [inside as any, after as any, before as any],
    "2026-07",
    "2026-07-31"
  )
  assert.equal(issues.length, 2)
  assert.ok(issues.every((i) => i.code === "OUT_OF_HORIZON_INCLUDED"))
  assert.ok(issues.some((i) => i.path.includes("A")))
  assert.ok(issues.some((i) => i.path.includes("B")))
})

test("project: denominator-flagged event excluded outside horizon yields DENOMINATOR_MISSING, not zero", () => {
  const out = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "N",
          effectiveDate: "2026-07-05",
          flowKind: "NON_CASH",
          amount: money("700"),
          scrNumerator: true,
        }),
        makeEvent({
          eventId: "D_LATE",
          effectiveDate: "2026-08-05",
          flowKind: "NON_CASH",
          amount: money("100000"),
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { N: TREAT_EXPENSE, D_LATE: TREAT_NONE },
      startPeriod: "2026-07",
      asOfDate: "2026-07-31",
      openingCash: money("0"),
    })
  )
  assert.equal(out.scr.status, "UNAVAILABLE")
  if (out.scr.status === "UNAVAILABLE") {
    assert.equal(out.scr.reason, "DENOMINATOR_MISSING")
    assert.equal(out.scr.numerator?.amountMinor, "700")
    assert.equal(out.scr.denominator, undefined)
  }
  assert.equal(out.completeness.status, "PARTIAL")
  assert.deepEqual(out.completeness.excludedEvents, [{ eventId: "D_LATE", reason: "AFTER_AS_OF" }])
})

test("project: negative controls — invalid classification and wrong SCR are rejected or unavailable", () => {
  // FINANCING mapped as EXPENSE must be rejected rather than silently accepted.
  const bad = projectMonthlyCore(
    makeInput({
      events: [
        makeEvent({
          eventId: "EQ",
          cashClass: "FINANCING",
          flowKind: "CASH_IN",
          amount: money("100000"),
        }),
      ],
      costTreatments: { EQ: TREAT_EXPENSE },
    })
  )
  assert.equal(bad.ok, false)
  if (!bad.ok) assert.ok(bad.issues.some((i) => i.code === "INVALID_TREATMENT_MATRIX"))

  // Zero denominator is never AVAILABLE/0-ratio/compliant.
  const zeroDenom = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "D",
          effectiveDate: "2026-07-05",
          flowKind: "NON_CASH",
          amount: money("0"),
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { D: TREAT_NONE },
      openingCash: money("0"),
    })
  )
  assert.equal(zeroDenom.scr.status, "UNAVAILABLE")
  assert.notEqual(zeroDenom.scr.status, "AVAILABLE")
  assert.equal("zone" in zeroDenom.scr, false)
  assert.equal("roundedRatioBps" in zeroDenom.scr, false)
})
