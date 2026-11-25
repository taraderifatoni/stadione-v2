import { writeFileSync } from "node:fs"
import { isDeepStrictEqual } from "node:util"
import { moneyFromMinor, moneyFromDecimal, subtractMoney, allocateResidual, parseMoney } from "../../src/lib/juara/w07/money.ts"
import { parseLocalDate, parseInstant, resolvePeriod } from "../../src/lib/juara/w07/calendar.ts"
import {
  aggregateCash, validateContractEvent, validateInstallmentIdentity,
  validateCount, validatePercent, serializeForRole, eventFingerprint, W07_POLICY_VERSION,
} from "../../src/lib/juara/w07/contracts.ts"

const money = (n: string) => moneyFromMinor(n)
const event = (overrides: Record<string, unknown> = {}) => {
  const r = validateContractEvent({
    eventId: "FX-RUN-1", sourceKind: "TEMPLATE_PRD", sourceLabel: "TEMPLATE_PRD", sourceRef: "RUN-1",
    clubId: "CLUB", seasonId: "SEASON", effectiveDate: "2026-07-01", cashClass: "OPERATING",
    flowKind: "CASH_IN", amount: money("1000"), revenue: true, scrNumerator: false,
    scrDenominator: true, assumptions: [{ id: "A", version: W07_POLICY_VERSION, value: true, sourceLabel: "RULEBOOK", decisionRef: "D1" }],
    ...overrides,
  })
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.event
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

check("FX-MON-01", "4", () => subtractMoney(money("55000000000"), money("54999999996")).amountMinor, "Rp0.04 = 4 minor units")
check("FX-MON-02", "-100001", () => moneyFromDecimal("-1000.005").amountMinor, "negative half tie away from zero")
check("FX-MON-04", ["3333", "3333", "3334"], () => allocateResidual("10000", [1, 1, 1]).map((m) => m.amountMinor))
const cash = aggregateCash([
  event({ eventId: "OP", amount: money("1000"), revenue: true, scrDenominator: true }),
  event({ eventId: "FIN", cashClass: "FINANCING", amount: money("5000"), revenue: false, scrDenominator: false }),
  event({ eventId: "OUT", flowKind: "CASH_OUT", amount: money("2000"), revenue: false, scrDenominator: false }),
], money("10000"))
check("FX-CAS-01", { closing: "14000", revenue: "1000", financing: "5000" },
  () => ({ closing: cash.closing.amountMinor, revenue: cash.revenue.amountMinor, financing: cash.financingInflow.amountMinor }))
rejects("FX-CAS-02", () => validateContractEvent({
  ...event({ eventId: "BAD-EQ", cashClass: "FINANCING", revenue: false, scrDenominator: false }),
  revenue: true, scrDenominator: true,
}), "owner financing cannot be revenue/SCR denominator")
const i1 = event({ eventId: "I1", effectiveDate: "2027-01-01", flowKind: "CASH_OUT", amount: money("3000"), revenue: false, scrDenominator: false })
const i2 = event({ eventId: "I2", effectiveDate: "2027-01-01", flowKind: "CASH_OUT", amount: money("2000"), revenue: false, scrDenominator: false })
check("FX-CAS-03", 0, () => validateInstallmentIdentity([i1, i2]).length, "distinct same-month installments allowed")
check("FX-CAS-04", "DUPLICATE_EVENT_IDENTITY", () => validateInstallmentIdentity([i1, structuredClone(i1)])[0]?.code)
check("FX-CAS-05", "CONFLICTING_REPLAY", () => validateInstallmentIdentity([i1, { ...i2, eventId: "I1" }])[0]?.code)
check("FX-CAL-01", { leapAccepted: true, nonLeapRejected: true }, () => {
  let leapAccepted = false, nonLeapRejected = false
  try { parseLocalDate("2028-02-29"); leapAccepted = true } catch {}
  try { parseLocalDate("2027-02-29") } catch { nonLeapRejected = true }
  return { leapAccepted, nonLeapRejected }
})
const ctx = { fiscalYearStartMonth: 7, resolvedSeasonId: "SEASON" }
check("FX-CAL-03", { fiscalYear: 2027, fiscalMonth: 8, day: 29, days: 29 },
  () => { const p = resolvePeriod("2028-02-29T12:00:00+07:00", ctx); return { fiscalYear: p.fiscalYear, fiscalMonth: p.fiscalMonth, day: p.dayOfMonth, days: p.daysInMonth } })
check("FX-CAL-04", { lastMonth: 12, firstMonth: 1, lastEnd: "2029-07-01T00:00:00+07:00" }, () => {
  const last = resolvePeriod("2029-06-30T23:59:59+07:00", ctx)
  const first = resolvePeriod("2029-07-01T00:00:00+07:00", ctx)
  return { lastMonth: last.fiscalMonth, firstMonth: first.fiscalMonth, lastEnd: last.endDateExclusive }
})
rejects("FX-CAL-05", () => parseInstant("2028-07-01T00:00:00Z"))
check("FX-MON-06", { count: true, percent: true }, () => ({ count: validateCount({ kind: "COUNT", value: 12000 }), percent: validatePercent({ kind: "PERCENT", basisPoints: 5980 }) }))
rejects("FX-MON-07", () => parseMoney({ kind: "PERCENT", basisPoints: 5980 }))
const redacted = serializeForRole({ ...event(), transfer_fee_capitalized_enc: "SECRET" } as any, "SPO")
check("FX-PROV-03", { hasAmount: false, hasEnc: false }, () => ({ hasAmount: "amount" in redacted, hasEnc: Object.keys(redacted).some((k) => k.includes("enc")) }))

// Boundary regressions from OwnerRep W07 contract audit.
const assumption = { id: "A", version: W07_POLICY_VERSION, value: "SAFE", sourceLabel: "RULEBOOK", decisionRef: "D1" }
check("BD-ASS-01", "INVALID_ASSUMPTIONS", () => (validateContractEvent({
  ...event({ eventId: "BD-ASS" }), assumptions: [{ id: "A", version: W07_POLICY_VERSION, sourceLabel: "RULEBOOK", decisionRef: "D1" }],
}) as any)?.issues?.[0]?.code)
const canary = { ...event({ eventId: "BD-RED" }), assumptions: [{ ...assumption, value: { amountMinor: "123456700", salary_enc: "SECRET" }, salary_enc: "SECRET" }], _enc: "SECRET" }
check("BD-RED-01", "INVALID_ASSUMPTIONS", () => {
  try { serializeForRole(canary as any, "SPO"); return "NO_ERROR" }
  catch (e: any) { return e.code }
})
const original = event({ eventId: "BD-CAN" })
const reordered = Object.fromEntries(Object.entries(original).reverse())
check("BD-CAN-01", true, () => eventFingerprint(original) === eventFingerprint(reordered))
const usd = { amountMinor: "100", currency: "USD", scale: 2 }
check("BD-ALL-01", "UNSUPPORTED_CURRENCY", () => { try { allocateResidual(usd as any, [1, 1]); return "NO_ERROR" } catch (e: any) { return e.code } })
check("BD-ALL-03", ["0", "1", "0"], () => allocateResidual("1", [5000, 5000, 0]).map((m) => m.amountMinor))
check("BD-CAS-01", "CASH_FRACTION_REJECTED", () => (validateContractEvent({
  ...event({ eventId: "BD-CASH" }), amount: money("1"),
}) as any)?.issues?.[0]?.code)
check("BD-CAL-01", [1795582800001, 1795582800999], () => [
  parseInstant("2026-11-25T12:00:00.001+07:00").epochMs,
  parseInstant("2026-11-25T12:00:00.999+07:00").epochMs,
])
check("BD-CAL-04", "INVALID_SEASON_CONTEXT", () => {
  try { resolvePeriod("2026-11-25T12:00:00+07:00", { fiscalYearStartMonth: 7, resolvedSeasonId: { bad: true } }); return "NO_ERROR" }
  catch (e: any) { return e.code }
})


// DTO/identity closure regressions.
check("DT-MON-01", "UNKNOWN_MONEY_FIELD", () => { try { parseMoney({ amountMinor: "100", currency: "IDR", scale: 2, salary_enc: "SECRET" } as any); return "NO_ERROR" } catch (e: any) { return e.code } })
check("DT-MON-06", true, () => {
  const input: any = { amountMinor: "100", currency: "IDR", scale: 2 }
  const parsed: any = parseMoney(input)
  input.amountMinor = "999"
  return parsed.amountMinor === "100" && Object.keys(parsed).length === 3
})
const idA = event({ eventId: "E1" })
const idB = event({ eventId: " E1 " })
check("DT-ID-01", "DUPLICATE_EVENT_IDENTITY", () => validateInstallmentIdentity([idA, idB])[0]?.code)
check("DT-SER-01", "REQUIRED_STRING", () => {
  try { serializeForRole({ ...event({ eventId: "DT-SER" }), sourceRef: { salary_enc: "SECRET" } }, "SPO"); return "NO_ERROR" }
  catch (e: any) { return e.code }
})

// Deliberately wrong controls: the runner must detect, not hide, these mismatches.
check("NEG-UNIT-01", "4", () => "400", "harness mismatch only; not a production validator rejection")
check("NEG-ROUND-01", "-100001", () => moneyFromDecimal("-1000.004").amountMinor, "harness mismatch only; not a production validator rejection")
rejects("NEG-CLASS-01", () => validateContractEvent({ ...event({ eventId: "NEG", cashClass: "FINANCING", revenue: false, scrDenominator: false }), revenue: true }), "intentionally wrong classification must be REJECTED")

const expectedFailures = new Set(["NEG-UNIT-01", "NEG-ROUND-01"])
const failed = rows.filter((r) => r.status === "FAILED" && !expectedFailures.has(r.id))
const negativeControlsOk = rows.filter((r) => expectedFailures.has(r.id)).every((r) => r.status === "FAILED")
const exitCode = failed.length || !negativeControlsOk ? 1 : 0
const result = {
  policyVersion: W07_POLICY_VERSION,
  command: "TZ=Asia/Jakarta node --import ./tests/alias-register.mjs scripts/juara/w07_fixture_runner.ts",
  runtime: { node: process.version, bun: (globalThis as any).Bun?.version ?? null, tz: "Asia/Jakarta" },
  exitCode,
  summary: { total: rows.length, passed: rows.filter((r) => r.status === "PASSED").length,
    failedAsExpected: rows.filter((r) => r.status === "FAILED" && expectedFailures.has(r.id)).length,
    unexpectedFailures: failed.length },
  fixtures: rows,
}
writeFileSync("docs/execution/rehearsals/w07/fixture-results.json", JSON.stringify(result, null, 2) + "\n")
console.log(JSON.stringify(result.summary))
process.exitCode = exitCode
