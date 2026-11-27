import test from "node:test"
import assert from "node:assert/strict"
import { projectMonthly } from "../../src/lib/juara/w08/projection.ts"
import { projectForRole as roleSafe } from "../../src/lib/juara/w08/role-safe.ts"
import { moneyFromMinor } from "../../src/lib/juara/w07/money.ts"

function ev(overrides: any = {}) {
  return {
    eventId: "E1", sourceKind: "INPUT_MANUAL_KLUB", sourceLabel: "t", sourceRef: "r",
    clubId: "C1", seasonId: "S1", effectiveDate: "2026-07-15", cashClass: "OPERATING",
    flowKind: "CASH_OUT", amount: moneyFromMinor("100000"), revenue: false,
    scrNumerator: false, scrDenominator: false, assumptions: [], ...overrides,
  }
}
function input(overrides: any = {}) {
  const events = overrides.events ?? [ev()]
  const treatments: any = {}
  for (const e of events) treatments[e.eventId] = overrides.treatment ?? { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }
  return {
    policyVersion: "w08-monthly-projection-v1", modelVersion: "w08-monthly-model-v1",
    clubId: "C1", seasonId: "S1", resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31", startPeriod: "2026-07", openingCash: moneyFromMinor("0"),
    events, modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: treatments, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } },
    ...Object.fromEntries(Object.entries(overrides).filter(([k]) => k !== "treatment")),
  }
}

test("amortization residual exact", () => {
  const e = ev({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: moneyFromMinor("100000"), scrNumerator: true })
  const r = projectMonthly(input({ events: [e], asOfDate: "2026-09-30", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  const exps = r.output.periods.map((p) => BigInt(p.recognizedExpense.amountMinor))
  assert.equal(exps.reduce((a, b) => a + b, BigInt(0)).toString(), "100000")
  // truncated: 33333, 33333, 33334
  assert.deepEqual(exps.map(String), ["33333", "33333", "33334"])
})

test("capex not expense in cash month but amortized later", () => {
  const e = ev({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: moneyFromMinor("100000"), effectiveDate: "2026-07-15", scrNumerator: true })
  const r = projectMonthly(input({ events: [e], asOfDate: "2026-09-30", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-08", durationMonths: 2, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  // July: cash outflow 100000, no expense
  assert.equal(r.output.periods[0].recognizedExpense.amountMinor, "0")
  assert.equal(r.output.periods[0].investingOutflow.amountMinor, "100000")
  // August+September: amortization 50000 each
  assert.equal(r.output.periods[1].recognizedExpense.amountMinor, "50000")
  assert.equal(r.output.periods[2].recognizedExpense.amountMinor, "50000")
})

test("installment: no double count expense+amortization", () => {
  const e = ev({ eventId: "C1", cashClass: "OPERATING", flowKind: "CASH_OUT", amount: moneyFromMinor("100000") })
  const r = projectMonthly(input({ events: [e], treatment: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  // EXPENSE never produces amortization contribution
  const amortContribs = r.output.periods.flatMap((p) => p.contributions.filter((c) => c.component === "AMORTIZATION"))
  assert.equal(amortContribs.length, 0)
})

test("financing never revenue/denominator", () => {
  const e = ev({ eventId: "F1", cashClass: "FINANCING", flowKind: "CASH_IN", amount: moneyFromMinor("100000"), revenue: true, scrDenominator: true })
  const r = projectMonthly(input({ events: [e], treatment: { kind: "NONE" } }))
  assert.equal(r.ok, false)
})

test("SCR unavailable: missing denominator", () => {
  const e = ev({ eventId: "R1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: moneyFromMinor("100000"), revenue: true, scrNumerator: true, scrDenominator: false })
  // need a treatment; make EXPENSE
  const r = projectMonthly(input({ events: [e], treatment: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.output.scr.status, "UNAVAILABLE")
  if (r.output.scr.status === "UNAVAILABLE") assert.equal(r.output.scr.reason, "DENOMINATOR_MISSING")
})

test("SCR unavailable: zero denominator", () => {
  // denominator event with amount 0 not possible? use NON_CASH amount 0
  const n = ev({ eventId: "N1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: moneyFromMinor("100000"), revenue: true, scrNumerator: true, scrDenominator: false })
  const d = ev({ eventId: "D1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: moneyFromMinor("0"), revenue: true, scrNumerator: false, scrDenominator: true, effectiveDate: "2026-07-16" })
  const treatments: any = { N1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }, D1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }
  const r = projectMonthly({
    policyVersion: "w08-monthly-projection-v1", modelVersion: "w08-monthly-model-v1",
    clubId: "C1", seasonId: "S1", resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31", startPeriod: "2026-07", openingCash: moneyFromMinor("0"),
    events: [n, d], modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: treatments, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } },
  })
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.output.scr.status, "UNAVAILABLE")
  if (r.output.scr.status === "UNAVAILABLE") assert.equal(r.output.scr.reason, "DENOMINATOR_ZERO")
})

test("SCR available zone", () => {
  const n = ev({ eventId: "N1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: moneyFromMinor("50000"), revenue: true, scrNumerator: true, scrDenominator: false })
  const d = ev({ eventId: "D1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: moneyFromMinor("100000"), revenue: true, scrNumerator: false, scrDenominator: true, effectiveDate: "2026-07-16" })
  const treatments: any = { N1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }, D1: { kind: "NONE" } }
  // denominator D1 must be NONE? revenue true with NONE allowed? matrix says scrDenominator requires revenue:true; treatment NONE ok for denominator-only? 
  const r = projectMonthly({
    policyVersion: "w08-monthly-projection-v1", modelVersion: "w08-monthly-model-v1",
    clubId: "C1", seasonId: "S1", resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31", startPeriod: "2026-07", openingCash: moneyFromMinor("0"),
    events: [n, d], modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: treatments, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } },
  })
  // D1 treatment NONE but scrDenominator true & revenue true: matrix allows (NONE can carry denominator? proposed matrix says scrNumerator requires EXPENSE/CAPITALIZE, but denominator only requires revenue). Should pass.
  assert.equal(r.ok, true, r.ok ? "" : (r as any).issues.map((i: any) => i.code).join(","))
  if (!r.ok) return
  if (r.output.scr.status === "AVAILABLE") {
    assert.equal(r.output.scr.zone, "GREEN") // 50%
    assert.equal(r.output.scr.roundedRatioBps, "5000")
  }
})

test("role-safe restricted no amounts", () => {
  const r = projectMonthly(input())
  assert.equal(r.ok, true)
  if (!r.ok) return
  const out: any = roleSafe(r.output, "SPO")
  assert.equal(out.role, "SPO")
  assert.equal(out.periodCount, 1)
  assert.ok(!("projection" in out))
  // ensure no amount keys
  const keys = Object.keys(out)
  assert.deepEqual(keys.sort(), ["clubId", "completenessStatus", "modelVersion", "periodCount", "policyVersion", "role", "seasonId", "unavailableFieldNames"].sort())
})

test("role-safe unknown role", () => {
  const r = projectMonthly(input())
  assert.equal(r.ok, true)
  if (!r.ok) return
  const out: any = roleSafe(r.output, "HACKER")
  assert.equal(out.error, "UNSUPPORTED_ROLE")
})

test("completeness partial on excluded event", () => {
  const e = ev({ eventId: "FUTURE", effectiveDate: "2026-09-15" })
  const r = projectMonthly(input({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "NONE" } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.output.completeness.status, "PARTIAL")
  assert.equal(r.output.completeness.excludedEvents[0].reason, "AFTER_AS_OF")
})

test("amortization unrecognized after as-of", () => {
  const e = ev({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: moneyFromMinor("100000"), scrNumerator: true })
  const r = projectMonthly(input({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.output.completeness.unrecognizedAmortization.length, 1)
  assert.equal(r.output.completeness.unrecognizedAmortization[0].remainingMinor, "66667")
})

test("provenance contribution fields", () => {
  const r = projectMonthly(input())
  assert.equal(r.ok, true)
  if (!r.ok) return
  const c = r.output.periods[0].contributions[0]
  assert.ok(c.contributionId)
  assert.equal(c.units, "IDR_MINOR")
  assert.equal(c.policyVersion, "w08-monthly-projection-v1")
  assert.equal(c.modelVersion, "w08-monthly-model-v1")
})