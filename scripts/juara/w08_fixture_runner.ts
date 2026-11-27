import { writeFileSync } from "node:fs"
import { isDeepStrictEqual } from "node:util"
import { moneyFromMinor } from "../../src/lib/juara/w07/money.ts"
import { projectMonthly } from "../../src/lib/juara/w08/projection.ts"
import { projectForRole } from "../../src/lib/juara/w08/role-safe.ts"

const money = (n: string) => moneyFromMinor(n)

function baseEvent(overrides: any = {}) {
  return {
    eventId: "E1",
    sourceKind: "INPUT_MANUAL_KLUB",
    sourceLabel: "test",
    sourceRef: "ref1",
    clubId: "C1",
    seasonId: "S1",
    effectiveDate: "2026-07-15",
    cashClass: "OPERATING",
    flowKind: "CASH_IN",
    amount: money("100000"),
    revenue: false,
    scrNumerator: false,
    scrDenominator: false,
    assumptions: [],
    ...overrides,
  }
}

function baseInput(overrides: any = {}) {
  const events = overrides.events ?? [baseEvent()]
  const treatments: any = {}
  for (const e of events) treatments[e.eventId] = overrides.treatment ?? { kind: "NONE" }
  const { treatment, events: _e, ...rest } = overrides
  return {
    policyVersion: "w08-monthly-projection-v1",
    modelVersion: "w08-monthly-model-v1",
    clubId: "C1",
    seasonId: "S1",
    resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31",
    startPeriod: "2026-07",
    openingCash: money("500000"),
    events,
    modelPolicy: {
      modelVersion: "w08-monthly-model-v1",
      costTreatments: treatments,
      scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
    },
    ...rest,
  }
}

const rows: Array<{ id: string; expected: unknown; observed?: unknown; status: string; note?: string }> = []
const check = (id: string, expected: unknown, fn: () => unknown, note?: string) => {
  try {
    const observed = fn()
    const ok = isDeepStrictEqual(expected, observed)
    rows.push({ id, expected, observed, status: ok ? "PASSED" : "FAILED", note })
  } catch (error) {
    rows.push({ id, expected, observed: String(error), status: "FAILED", note })
  }
}
const rejects = (id: string, fn: () => unknown, note?: string) => check(id, "REJECTED", () => {
  try {
    const out: any = fn()
    return out && typeof out === "object" && out.ok === false ? "REJECTED" : "ACCEPTED"
  } catch { return "REJECTED" }
}, note)

// Cash conservation
check("FX-CASH-01", true, () => {
  const r: any = projectMonthly(baseInput())
  if (!r.ok) throw new Error("not ok")
  const p = r.output.periods[0]
  const closing = BigInt(p.openingCash.amountMinor) + BigInt(p.totalInflow.amountMinor) - BigInt(p.totalOutflow.amountMinor)
  return closing.toString() === p.closingCash.amountMinor
}, "single month cash conservation")

check("FX-CASH-02", "-100000", () => {
  const r: any = projectMonthly(baseInput({ openingCash: money("0"), events: [baseEvent({ flowKind: "CASH_OUT", amount: money("100000") })], treatment: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }))
  if (!r.ok) throw new Error("not ok")
  return r.output.periods[0].closingCash.amountMinor
}, "negative closing allowed")

check("FX-CASH-03", "700000", () => {
  const e = baseEvent({ eventId: "E2", flowKind: "CASH_IN", amount: money("100000"), effectiveDate: "2026-08-10" })
  const r: any = projectMonthly(baseInput({ events: [baseEvent(), e], asOfDate: "2026-08-31", openingCash: money("500000"), treatment: { kind: "NONE" } }))
  // need per-event treatments; override modelPolicy manually below? baseInput uses single treatment for all -> ok NONE
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.totals.closingCash.amountMinor
}, "two-month running closing")

// Amortization residual
check("FX-AMORT-01", ["33333", "33333", "33334"], () => {
  const e = baseEvent({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: money("100000"), scrNumerator: true })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-09-30", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.periods.map((p: any) => p.recognizedExpense.amountMinor)
}, "amortization residual exact")

check("FX-AMORT-02", "100000", () => {
  const e = baseEvent({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: money("100000"), scrNumerator: true })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-09-30", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.periods.map((p: any) => BigInt(p.recognizedExpense.amountMinor)).reduce((a: bigint, b: bigint) => a + b, BigInt(0)).toString()
}, "amortization sum equals total")

check("FX-AMORT-03", ["0", "50000", "50000"], () => {
  const e = baseEvent({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: money("100000"), effectiveDate: "2026-07-15", scrNumerator: true })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-09-30", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-08", durationMonths: 2, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.periods.map((p: any) => p.recognizedExpense.amountMinor)
}, "capex amortized later, not cash month")

// SCR states
check("FX-SCR-01", "DENOMINATOR_MISSING", () => {
  const e = baseEvent({ eventId: "R1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: money("100000"), revenue: true, scrNumerator: true, scrDenominator: false })
  const r: any = projectMonthly(baseInput({ events: [e], treatment: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.scr.reason
}, "SCR missing denominator")

check("FX-SCR-02", "DENOMINATOR_ZERO", () => {
  const n = baseEvent({ eventId: "N1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: money("100000"), revenue: true, scrNumerator: true, scrDenominator: false })
  const d = baseEvent({ eventId: "D1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: money("0"), revenue: true, scrNumerator: false, scrDenominator: true, effectiveDate: "2026-07-16" })
  const r: any = projectMonthly({
    policyVersion: "w08-monthly-projection-v1", modelVersion: "w08-monthly-model-v1",
    clubId: "C1", seasonId: "S1", resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31", startPeriod: "2026-07", openingCash: money("0"),
    events: [n, d], modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: { N1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }, D1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } },
  })
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.scr.reason
}, "SCR zero denominator")

check("FX-SCR-03", "GREEN", () => {
  const n = baseEvent({ eventId: "N1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: money("50000"), revenue: true, scrNumerator: true, scrDenominator: false })
  const d = baseEvent({ eventId: "D1", cashClass: "OPERATING", flowKind: "NON_CASH", amount: money("100000"), revenue: true, scrNumerator: false, scrDenominator: true, effectiveDate: "2026-07-16" })
  const r: any = projectMonthly({
    policyVersion: "w08-monthly-projection-v1", modelVersion: "w08-monthly-model-v1",
    clubId: "C1", seasonId: "S1", resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31", startPeriod: "2026-07", openingCash: money("0"),
    events: [n, d], modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: { N1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }, D1: { kind: "NONE" } }, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } },
  })
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.scr.status === "AVAILABLE" ? r.output.scr.zone : r.output.scr.reason
}, "SCR available zone")

// Role-safe leakage
check("FX-ROLE-01", ["clubId", "completenessStatus", "modelVersion", "periodCount", "policyVersion", "role", "seasonId", "unavailableFieldNames"], () => {
  const r: any = projectMonthly(baseInput())
  if (!r.ok) throw new Error("not ok")
  const out: any = projectForRole(r.output, "SPO")
  return Object.keys(out).sort()
}, "restricted role no amounts")

check("FX-ROLE-02", "UNSUPPORTED_ROLE", () => {
  const r: any = projectMonthly(baseInput())
  if (!r.ok) throw new Error("not ok")
  const out: any = projectForRole(r.output, "HACKER")
  return out.error
}, "unknown role error")

// Validation before aggregation
rejects("FX-VAL-01", () => projectMonthly(baseInput({ events: [baseEvent({ clubId: "C2" })] })), "mixed club rejected")
rejects("FX-VAL-02", () => {
  const e = baseEvent({ supersedes: "X" })
  return projectMonthly(baseInput({ events: [e], treatment: { kind: "NONE" } }))
}, "supersedes unsupported")
check("FX-VAL-03", "PARTIAL", () => {
  const e = baseEvent({ eventId: "FUTURE", effectiveDate: "2026-09-15" })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "NONE" } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.completeness.status
}, "excluded event -> partial")
check("FX-VAL-04", "AFTER_AS_OF", () => {
  const e = baseEvent({ eventId: "FUTURE", effectiveDate: "2026-09-15" })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "NONE" } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.completeness.excludedEvents[0].reason
}, "after as-of reason")
check("FX-VAL-05", 1, () => {
  const e = baseEvent({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: money("100000"), scrNumerator: true })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.completeness.unrecognizedAmortization.length
}, "amortization extends after as-of")
check("FX-VAL-06", "66667", () => {
  const e = baseEvent({ eventId: "C1", cashClass: "INVESTING", flowKind: "CASH_OUT", amount: money("100000"), scrNumerator: true })
  const r: any = projectMonthly(baseInput({ events: [e], asOfDate: "2026-07-31", treatment: { kind: "CAPITALIZE", schedule: { startPeriod: "2026-07", durationMonths: 3, rounding: "EXACT_MINOR_RESIDUAL_LAST" } } }))
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.output.completeness.unrecognizedAmortization[0].remainingMinor
}, "remaining minor")

// Negative controls (must fail to prove runner detects mismatches)
check("NEG-CASH-01", "999999", () => "0", "intentional mismatch")
rejects("NEG-CLASS-01", () => projectMonthly(baseInput({ events: [baseEvent({ cashClass: "FINANCING", flowKind: "CASH_IN", revenue: true, scrDenominator: true })], treatment: { kind: "NONE" } })), "intentionally wrong classification must be REJECTED")

const expectedFailures = new Set(["NEG-CASH-01"])
const failed = rows.filter((r) => r.status === "FAILED" && !expectedFailures.has(r.id))
const negativeControlsOk = rows.filter((r) => expectedFailures.has(r.id)).every((r) => r.status === "FAILED")
const exitCode = failed.length || !negativeControlsOk ? 1 : 0
const result = {
  policyVersion: "w08-monthly-projection-v1",
  command: "TZ=Asia/Jakarta node --import ./tests/alias-register.mjs scripts/juara/w08_fixture_runner.ts",
  runtime: { node: process.version, bun: (globalThis as any).Bun?.version ?? null, tz: "Asia/Jakarta" },
  exitCode,
  summary: { total: rows.length, passed: rows.filter((r) => r.status === "PASSED").length,
    failedAsExpected: rows.filter((r) => r.status === "FAILED" && expectedFailures.has(r.id)).length,
    unexpectedFailures: failed.length },
  fixtures: rows,
}
writeFileSync("docs/execution/rehearsals/w08/fixture-results.json", JSON.stringify(result, null, 2) + "\n")
console.log(JSON.stringify(result.summary))
process.exitCode = exitCode
