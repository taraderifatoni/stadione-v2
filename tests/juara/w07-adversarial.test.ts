// OwnerRep worker D6 / W07 independent adversarial fixtures.
// Scope: hardcoded expected values only. Expected values are NEVER produced by
// the helper under test; every assertion below uses a literal expected value.
// Free model only: opencode-go/hy4-flash-free. No fallback, no runtime mutation,
// no provider/payment call, no ACK.
//
// Canonical API surface (from PM W07_CANONICAL_RECONCILIATION, w07-money-calendar-v1):
//   contracts.ts : validateContractEvent, aggregateCash, validateInstallmentIdentity,
//                  validateCount, validatePercent, W07_POLICY_VERSION
//   money.ts     : parseMoney, addMoney, subtractMoney (+ rounding/allocation helpers)
//   calendar.ts  : parseLocalDate (+ instant/period resolution helpers)
// Import may fail until PM/D1 modules exist in this worktree; that is reported,
// not rewritten. Optional helpers are resolved lazily inside the specific test
// that needs them so canonical tests remain independent of helper naming.

import test from "node:test"
import assert from "node:assert/strict"
import * as contracts from "../../src/lib/juara/w07/contracts.ts"
import * as money from "../../src/lib/juara/w07/money.ts"
import * as calendar from "../../src/lib/juara/w07/calendar.ts"

const {
  validateContractEvent,
  aggregateCash,
  validateInstallmentIdentity,
  validateCount,
  validatePercent,
  W07_POLICY_VERSION,
} = contracts
const { parseMoney, addMoney, subtractMoney } = money
const { parseLocalDate } = calendar

type AnyRec = Record<string, unknown>
type Fn = (...args: any[]) => any

/** Lazily resolve an optional helper by a small set of agreed candidate names. */
const helper = (mod: AnyRec, names: string[]): Fn => {
  for (const name of names) {
    const candidate = mod[name]
    if (typeof candidate === "function") return candidate as Fn
  }
  throw new Error(`W07 helper missing; expected one of: ${names.join(" | ")}`)
}

const minorOf = (v: any): string => (typeof v === "string" ? v : v && v.amountMinor)
const codes = (r: any): string[] => (r && r.ok) ? [] : ((r && r.issues) || []).map((i: any) => i.code)

const moneyDto = (amountMinor: string): any => ({ amountMinor, currency: "IDR", scale: 2 })

const baseEvent = (overrides: AnyRec = {}): AnyRec => ({
  eventId: "FX-EVT-000",
  sourceKind: "TEMPLATE_PRD",
  sourceLabel: "TEMPLATE_PRD",
  sourceRef: "FX-REF-01",
  clubId: "FX-CLUB-01",
  seasonId: "FX-SEASON-2026-27",
  effectiveDate: "2026-07-01",
  cashClass: "OPERATING",
  flowKind: "CASH_IN",
  amount: moneyDto("1000"),
  revenue: false,
  scrNumerator: false,
  scrDenominator: false,
  assumptions: [{
    id: "FX-ASSUMP-01",
    version: "w07-money-calendar-v1",
    value: true,
    sourceLabel: "TEMPLATE_PRD",
    decisionRef: "FX-DEC-01",
  }],
  ...overrides,
})

const mustEvent = (overrides: AnyRec = {}): any => {
  const result = validateContractEvent(baseEvent(overrides))
  assert.equal(result.ok, true, `base fixture must validate; got ${JSON.stringify(codes(result))}`)
  return (result as any).event
}

// ---------------------------------------------------------------------------
// MONEY
// ---------------------------------------------------------------------------

test("FX-MON-01 money: 550000000.00 - 549999999.96 = amountMinor 4 (Rp0.04), not Rp4", () => {
  const a = parseMoney(moneyDto("55000000000"))
  const b = parseMoney(moneyDto("54999999996"))
  const out: any = subtractMoney(a, b)
  assert.equal(out.amountMinor, "4")
  assert.equal(out.currency, "IDR")
  assert.equal(out.scale, 2)
  assert.notEqual(out.amountMinor, "400")
})

test("FX-MON-02 money: negative half tie rounds away from zero", () => {
  const round = helper(money as AnyRec, ["roundToMinor", "roundMoney", "roundHalfUp", "moneyFromDecimal"])
  const out = minorOf(round("-1000.005", 2))
  assert.equal(out, "-100001")
  assert.notEqual(out, "-100000")
})

test("FX-MON-03 money: positive rounding boundaries (below/at/above half)", () => {
  const round = helper(money as AnyRec, ["roundToMinor", "roundMoney", "roundHalfUp", "moneyFromDecimal"])
  assert.equal(minorOf(round("1000.004", 2)), "100000")
  assert.equal(minorOf(round("1000.005", 2)), "100001")
  assert.equal(minorOf(round("1000.006", 2)), "100001")
})

test("FX-MON-04 money: residual allocation conserves the total deterministically (residual to last)", () => {
  const allocate = helper(money as AnyRec, ["allocateResidual", "allocateByWeights", "allocateMoney"])
  const parts: any[] = allocate("10000", [1, 1, 1])
  const observed = parts.map(minorOf)
  assert.deepEqual(observed, ["3333", "3333", "3334"])
  assert.equal(observed.reduce((sum, x) => sum + Number(x), 0), 10000)
  assert.notDeepEqual(observed, ["3333", "3333", "3333"])
})

test("FX-MON-05 money: addition is exact at scale 2", () => {
  const out: any = addMoney(parseMoney(moneyDto("10000")), parseMoney(moneyDto("4000")))
  assert.equal(out.amountMinor, "14000")
})

test("FX-MON-06 money: attendance CountDTO is rejected as MoneyDTO (both directions)", () => {
  assert.equal(validateCount({ kind: "COUNT", value: 12000 }), true)
  assert.equal(validateCount(moneyDto("12000")), false)
  const asAmount = validateContractEvent(baseEvent({ amount: { kind: "COUNT", value: 12000 } }))
  assert.equal(asAmount.ok, false)
  assert.ok(codes(asAmount).includes("INVALID_MONEY"))
})

test("FX-MON-07 money: PercentDTO is a distinct scalar type, never money", () => {
  assert.equal(validatePercent({ kind: "PERCENT", basisPoints: 5980 }), true)
  assert.equal(validatePercent(moneyDto("5980")), false)
  assert.equal(validateCount({ kind: "PERCENT", basisPoints: 5980 }), false)
  const asAmount = validateContractEvent(baseEvent({ amount: { kind: "PERCENT", basisPoints: 5980 } }))
  assert.equal(asAmount.ok, false)
  assert.ok(codes(asAmount).includes("INVALID_MONEY"))
})

test("FX-MON-08 money: unsupported currency and malformed minor units rejected (no implicit FX)", () => {
  assert.throws(() => parseMoney({ amountMinor: "5980", currency: "USD", scale: 2 } as any))
  assert.throws(() => parseMoney({ amountMinor: 5980, currency: "IDR", scale: 2 } as any))
  assert.throws(() => parseMoney({ amountMinor: "59.80", currency: "IDR", scale: 2 } as any))
  assert.throws(() => parseMoney({ amountMinor: "1e3", currency: "IDR", scale: 2 } as any))
})

// ---------------------------------------------------------------------------
// CLASSIFICATION / CASH
// ---------------------------------------------------------------------------

test("FX-CAS-01 cash: opening100 + operating10 + financing50 - outflow20 = closing140; revenue stays10", () => {
  const events = [
    mustEvent({ eventId: "FX-EVT-OP-REV", cashClass: "OPERATING", flowKind: "CASH_IN", amount: moneyDto("1000"), revenue: true }),
    mustEvent({ eventId: "FX-EVT-FIN", cashClass: "FINANCING", flowKind: "CASH_IN", amount: moneyDto("5000"), revenue: false, scrDenominator: false }),
    mustEvent({ eventId: "FX-EVT-OUT", cashClass: "OPERATING", flowKind: "CASH_OUT", amount: moneyDto("2000"), revenue: false }),
  ]
  const s: any = aggregateCash(events, parseMoney(moneyDto("10000")))
  assert.equal(s.opening.amountMinor, "10000")
  assert.equal(s.operatingInflow.amountMinor, "1000")
  assert.equal(s.investingInflow.amountMinor, "0")
  assert.equal(s.financingInflow.amountMinor, "5000")
  assert.equal(s.totalInflow.amountMinor, "6000")
  assert.equal(s.outflow.amountMinor, "2000")
  assert.equal(s.closing.amountMinor, "14000")
  assert.equal(s.revenue.amountMinor, "1000")
  assert.equal(s.scrNumerator.amountMinor, "0")
  assert.equal(s.scrDenominator.amountMinor, "0")
})

test("FX-CAS-02 cash: owner financing is a financing inflow, not revenue or SCR denominator", () => {
  const events = [
    mustEvent({ eventId: "FX-EVT-OP-REV", cashClass: "OPERATING", flowKind: "CASH_IN", amount: moneyDto("1000"), revenue: true }),
    mustEvent({ eventId: "FX-EVT-FIN", cashClass: "FINANCING", flowKind: "CASH_IN", amount: moneyDto("5000"), revenue: false, scrDenominator: false }),
    mustEvent({ eventId: "FX-EVT-OUT", cashClass: "OPERATING", flowKind: "CASH_OUT", amount: moneyDto("2000"), revenue: false }),
  ]
  const s: any = aggregateCash(events, parseMoney(moneyDto("10000")))
  assert.equal(s.financingInflow.amountMinor, "5000")
  assert.equal(s.revenue.amountMinor, "1000")
  assert.equal(s.scrDenominator.amountMinor, "0")
  assert.notEqual(s.financingInflow.amountMinor, s.revenue.amountMinor)
})

test("FX-CAS-02-NEG cash: invalid cash class / flow kind / boolean classification rejected", () => {
  const badClass = validateContractEvent(baseEvent({ cashClass: "EQUITY" }))
  assert.equal(badClass.ok, false)
  assert.ok(codes(badClass).includes("INVALID_CASH_CLASS"))

  const badFlow = validateContractEvent(baseEvent({ flowKind: "IN_SPECIE" }))
  assert.equal(badFlow.ok, false)
  assert.ok(codes(badFlow).includes("INVALID_FLOW_KIND"))

  const badBool = validateContractEvent(baseEvent({ revenue: "yes" }))
  assert.equal(badBool.ok, false)
  assert.ok(codes(badBool).includes("INVALID_BOOLEAN"))
})

// DEFERRED semantic control: PM's canonical validateContractEvent currently
// checks field types but does not enforce the equity-as-revenue rule. This test
// records the required adversarial expectation; it is expected to stay red
// until the semantic guard exists. See expected-fixtures.json status DEFERRED.
test("FX-CAS-02-DEFERRED cash: equity-as-revenue semantic guard (DEFERRED)", () => {
  const bad = baseEvent({
    eventId: "FX-EVT-EQ-BAD",
    cashClass: "FINANCING",
    flowKind: "CASH_IN",
    amount: moneyDto("5000"),
    revenue: true,
    scrDenominator: true,
  })
  assert.equal(validateContractEvent(bad).ok, false,
    "financing/equity must not be accepted as revenue or SCR denominator")
})

test("FX-CAS-03 installments: two distinct identities in the same month are allowed and aggregate", () => {
  const e1 = mustEvent({ eventId: "FX-INST-01", effectiveDate: "2027-01-01", flowKind: "CASH_OUT", amount: moneyDto("3000") })
  const e2 = mustEvent({ eventId: "FX-INST-02", effectiveDate: "2027-01-01", flowKind: "CASH_OUT", amount: moneyDto("2000") })
  assert.deepEqual(validateInstallmentIdentity([e1, e2]), [])
  const s: any = aggregateCash([e1, e2], parseMoney(moneyDto("0")))
  assert.equal(s.outflow.amountMinor, "5000")
})

test("FX-CAS-04 installments: duplicate event identity rejected even with identical payload", () => {
  const e = mustEvent({ eventId: "FX-INST-DUP", effectiveDate: "2027-01-01", amount: moneyDto("3000") })
  const issues: any = validateInstallmentIdentity([e, structuredClone(e)])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "DUPLICATE_EVENT_IDENTITY")
  assert.equal(issues[0].path, "eventId:FX-INST-DUP")
})

test("FX-CAS-05 installments: same identity with a different payload is CONFLICTING_REPLAY", () => {
  const e1 = mustEvent({ eventId: "FX-INST-CONF", effectiveDate: "2027-01-01", amount: moneyDto("3000") })
  const e2 = mustEvent({ eventId: "FX-INST-CONF", effectiveDate: "2027-01-01", amount: moneyDto("2000") })
  const issues: any = validateInstallmentIdentity([e1, e2])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "CONFLICTING_REPLAY")
})

test("FX-CAS-06 provenance: append-only correction uses a new identity and leaves the original intact", () => {
  const original = mustEvent({ eventId: "FX-INST-BASE", effectiveDate: "2027-01-01", amount: moneyDto("3000") })
  const snapshot = structuredClone(original)
  const correction = mustEvent({
    eventId: "FX-INST-BASE-REV1",
    effectiveDate: "2027-01-01",
    amount: moneyDto("2500"),
    supersedes: "FX-INST-BASE",
  } as AnyRec)
  const issues: any = validateInstallmentIdentity([original, correction])
  assert.deepEqual(issues, [])
  assert.deepEqual(original, snapshot)
  assert.equal(correction.supersedes, "FX-INST-BASE")
})

test("FX-CAS-07 installments: 50/30/20 at months 1/7/10 sums to full nominal (template, not universal law)", () => {
  const events = [
    mustEvent({ eventId: "FX-TPL-01", effectiveDate: "2026-07-01", flowKind: "CASH_OUT", amount: moneyDto("5000") }),
    mustEvent({ eventId: "FX-TPL-07", effectiveDate: "2027-01-01", flowKind: "CASH_OUT", amount: moneyDto("3000") }),
    mustEvent({ eventId: "FX-TPL-10", effectiveDate: "2027-04-01", flowKind: "CASH_OUT", amount: moneyDto("2000") }),
  ]
  assert.deepEqual(validateInstallmentIdentity(events), [])
  const s: any = aggregateCash(events, parseMoney(moneyDto("0")))
  assert.equal(s.outflow.amountMinor, "10000")
})

// ---------------------------------------------------------------------------
// CALENDAR
// ---------------------------------------------------------------------------

test("FX-CAL-01 calendar: parseLocalDate accepts FY boundaries and leap day, rejects non-leap/impossible dates", () => {
  assert.doesNotThrow(() => parseLocalDate("2026-07-01"))
  assert.doesNotThrow(() => parseLocalDate("2029-06-30"))
  assert.doesNotThrow(() => parseLocalDate("2028-02-29"))
  assert.throws(() => parseLocalDate("2027-02-29"))
  assert.throws(() => parseLocalDate("2029-02-29"))
  assert.throws(() => parseLocalDate("2028-02-30"))
  assert.throws(() => parseLocalDate("2029-07-32"))
})

test("FX-CAL-02 calendar: Z offset on a calendar date is rejected", () => {
  const r = validateContractEvent(baseEvent({ effectiveDate: "2028-02-29T00:00:00Z" }))
  assert.equal(r.ok, false)
  assert.ok(codes(r).includes("INVALID_DATE"))
})

const CAL_CONTEXT: AnyRec = {
  fiscalYearStartMonth: 7,
  timeZoneOffset: "+07:00",
  asOf: "2026-11-25T00:00:00+07:00",
  resolvedSeasonId: "FX-SEASON-RESOLVED",
}

test("FX-CAL-03 calendar: leap 2028-02-29 is fiscal month 8; non-leap controls are day 28 of 28", () => {
  const resolve = helper(calendar as AnyRec, ["resolvePeriod", "resolveInstant", "periodForInstant"])
  const leap: any = resolve("2028-02-29T12:00:00+07:00", CAL_CONTEXT)
  assert.equal(leap.fiscalYear, 2027)
  assert.equal(leap.fiscalMonth, 8)
  assert.equal(leap.dayOfMonth, 29)
  assert.equal(leap.daysInMonth, 29)

  const afterLeap: any = resolve("2028-03-01T12:00:00+07:00", CAL_CONTEXT)
  assert.equal(afterLeap.fiscalMonth, 9)

  const nonLeap27: any = resolve("2027-02-28T12:00:00+07:00", CAL_CONTEXT)
  assert.equal(nonLeap27.fiscalMonth, 8)
  assert.equal(nonLeap27.dayOfMonth, 28)
  assert.equal(nonLeap27.daysInMonth, 28)

  const nonLeap29: any = resolve("2029-02-28T12:00:00+07:00", CAL_CONTEXT)
  assert.equal(nonLeap29.fiscalMonth, 8)
  assert.equal(nonLeap29.dayOfMonth, 28)
  assert.equal(nonLeap29.daysInMonth, 28)
})

test("FX-CAL-04 calendar: end-of-month rollover is half-open with no gap and no overlap", () => {
  const resolve = helper(calendar as AnyRec, ["resolvePeriod", "resolveInstant", "periodForInstant"])
  const last: any = resolve("2029-06-30T23:59:59+07:00", CAL_CONTEXT)
  const first: any = resolve("2029-07-01T00:00:00+07:00", CAL_CONTEXT)
  assert.equal(last.fiscalMonth, 12)
  assert.equal(first.fiscalMonth, 1)
  assert.equal(last.endDateExclusive, "2029-07-01T00:00:00+07:00")
  assert.equal(first.startDate, "2029-07-01T00:00:00+07:00")
  assert.equal(first.endDateExclusive, "2029-08-01T00:00:00+07:00")
})

test("FX-CAL-05 calendar: explicit +07:00 instant accepted; Z and naive instants rejected", () => {
  const parseInstant = helper(calendar as AnyRec, ["parseInstant", "parseInstantStrict"])
  assert.doesNotThrow(() => parseInstant("2028-07-01T00:00:00+07:00"))
  assert.throws(() => parseInstant("2028-07-01T00:00:00Z"))
  assert.throws(() => parseInstant("2028-07-01T00:00:00"))
})

// ---------------------------------------------------------------------------
// PROVENANCE / REDACTION
// ---------------------------------------------------------------------------

test("FX-PROV-01 provenance: only canonical source labels are accepted", () => {
  const fileRow = validateContractEvent(baseEvent({ sourceKind: "FILE_ROW" }))
  assert.equal(fileRow.ok, false)
  assert.ok(codes(fileRow).includes("INVALID_SOURCE_KIND"))

  const unknown = validateContractEvent(baseEvent({ sourceKind: "UNKNOWN_LABEL" }))
  assert.equal(unknown.ok, false)

  assert.equal(validateContractEvent(baseEvent({ sourceKind: "TEMPLATE_PRD" })).ok, true)
  assert.equal(validateContractEvent(baseEvent({ sourceKind: "INPUT_MANUAL_KLUB" })).ok, true)
  assert.equal(validateContractEvent(baseEvent({ sourceKind: "DERIVED_ONLY" })).ok, true)
})

test("FX-PROV-02 provenance: assumptions must carry sourceLabel and decisionRef", () => {
  const bad = validateContractEvent(baseEvent({ assumptions: [{ id: "FX-A", version: "w07-money-calendar-v1" }] }))
  assert.equal(bad.ok, false)
  assert.ok(codes(bad).includes("INVALID_ASSUMPTIONS"))

  const good = validateContractEvent(baseEvent({
    assumptions: [{
      id: "FX-A",
      version: "w07-money-calendar-v1",
      value: true,
      sourceLabel: "TEMPLATE_PRD",
      decisionRef: "FX-DEC-01",
    }],
  }))
  assert.equal(good.ok, true)
})

// DEFERRED: requires PM's role-DTO serializer allowlist (not present in the
// canonical validator yet). Expected values are hardcoded; see JSON status.
test("FX-PROV-03 redaction: forbidden fields are absent not null, and injected _enc is stripped", () => {
  const serialize = helper(contracts as AnyRec, ["serializeForRole", "redactForRole", "serializeDtoForRole"])
  const event = mustEvent() as AnyRec
  event["transfer_fee_capitalized_enc"] = "FX-CIPHERTEXT"
  event["base_salary_monthly_enc"] = "FX-CIPHERTEXT"

  for (const role of ["OWN", "CEO", "FIN", "SPO", "COA", "SEC"]) {
    const out: AnyRec = serialize(event, role)
    const lowered = Object.keys(out).map((k) => k.toLowerCase())
    assert.equal("_enc" in out, false, `${role}: _enc must be absent, not null`)
    assert.equal("ciphertext" in out, false, `${role}: ciphertext must be absent, not null`)
    assert.equal("token" in out, false, `${role}: token must be absent, not null`)
    assert.equal("connectionString" in out, false, `${role}: connectionString must be absent, not null`)
    assert.equal(
      lowered.some((k) => k.includes("salary") || k.includes("pph") || k.includes("pnl")
        || k.includes("enc") || k.includes("ciphertext") || k.includes("token")
        || k.includes("connectionstring") || k.includes("equity") || k.includes("sponsorcontractvalue")),
      false,
      `${role}: no forbidden key may survive serialization`,
    )
  }
})

test("FX-PROV-04 redaction: role allowlist denies money fields to SPO/COA/SEC", () => {
  const serialize = helper(contracts as AnyRec, ["serializeForRole", "redactForRole", "serializeDtoForRole"])
  const event = mustEvent() as AnyRec
  const spo: AnyRec = serialize(event, "SPO")
  assert.equal("amount" in spo, false)
  const coa: AnyRec = serialize(event, "COA")
  assert.equal("amount" in coa, false)
  const own: AnyRec = serialize(event, "OWN")
  assert.equal("amount" in own, true)
})

test("FX-PROV-05 policy version is w07-money-calendar-v1", () => {
  assert.equal(W07_POLICY_VERSION, "w07-money-calendar-v1")
})
