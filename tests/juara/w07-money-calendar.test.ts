import test from "node:test"
import assert from "node:assert/strict"
import {
  addMoney,
  allocateMoney,
  allocateResidual,
  assertMoney,
  isCanonicalIntegerString,
  moneyFromDecimal,
  moneyFromMinor,
  parseMoney,
  roundHalfUpDecimal,
  subtractMoney,
  toDecimalString,
  MoneyError,
} from "../../src/lib/juara/w07/money.ts"
import { serializeForRole, validateContractEvent } from "../../src/lib/juara/w07/contracts.ts"
import {
  addMonths,
  containsDate,
  daysInMonth,
  endOfMonth,
  fiscalPeriod,
  fiscalYearLabel,
  isLeapYear,
  makePeriod,
  parseInstant,
  parseJakartaInstant,
  parseLocalDate,
  resolvePeriod,
  CalendarError,
  type ResolvedFiscalContext,
} from "../../src/lib/juara/w07/calendar.ts"

function moneyError(code: string, fn: () => unknown) {
  assert.throws(fn, (error: unknown) => error instanceof MoneyError && error.code === code, `expected ${code}`)
}
function calendarError(code: string, fn: () => unknown) {
  assert.throws(fn, (error: unknown) => error instanceof CalendarError && error.code === code, `expected ${code}`)
}

const ctx: ResolvedFiscalContext = { fiscalYearStartMonth: 7 }

test("canonical integer-string validation: strict, no float/exponent/leading zero/-0", () => {
  for (const ok of ["0", "4", "-4", "4583333333", "-55000000000"]) {
    assert.equal(isCanonicalIntegerString(ok), true)
    assert.doesNotThrow(() => assertMoney(moneyFromMinor(ok)))
  }
  for (const bad of ["", "04", "+4", "-0", "4.0", "1e3", " 4", "NaN", "Infinity"]) {
    assert.equal(isCanonicalIntegerString(bad), false)
    moneyError("INVALID_MINOR_UNIT", () => moneyFromMinor(bad))
  }
  moneyError("UNSUPPORTED_CURRENCY", () => assertMoney({ amountMinor: "1", currency: "USD", scale: 2 }))
  moneyError("UNSUPPORTED_SCALE", () => assertMoney({ amountMinor: "1", currency: "IDR", scale: 3 }))
  moneyError("INVALID_MONEY_TYPE", () => assertMoney(4))
})

test("exact subtraction: 550000000.00 - 549999999.96 = 0.04 = 4 minor units, NOT Rp4", () => {
  const exact = moneyFromDecimal("550000000.00")
  const roundedMonthlyTimes12 = moneyFromDecimal("549999999.96")
  assert.equal(exact.amountMinor, "55000000000")
  assert.equal(roundedMonthlyTimes12.amountMinor, "54999999996")
  const delta = subtractMoney(exact, roundedMonthlyTimes12)
  assert.equal(delta.amountMinor, "4")
  assert.equal(toDecimalString(delta), "0.04")
  assert.notEqual(toDecimalString(delta), "4.00")
})

test("add/subtract stay exact across signs", () => {
  const a = moneyFromDecimal("550000000.00")
  const b = moneyFromDecimal("-549999999.96")
  assert.equal(addMoney(a, b).amountMinor, "4")
  assert.equal(subtractMoney(moneyFromMinor("-4"), moneyFromMinor("6")).amountMinor, "-10")
  assert.equal(toDecimalString(moneyFromMinor("-4")), "-0.04")
})

test("roundHalfUpDecimal: exact decimal, negative half ties away from zero", () => {
  assert.equal(roundHalfUpDecimal("1.005", 2), "1.01")
  assert.equal(roundHalfUpDecimal("-1.005", 2), "-1.01")
  assert.equal(roundHalfUpDecimal("0.004", 2), "0.00")
  assert.equal(roundHalfUpDecimal("0.005", 2), "0.01")
  assert.equal(roundHalfUpDecimal("-0.005", 2), "-0.01")
  assert.equal(roundHalfUpDecimal("2.5", 0), "3")
  assert.equal(roundHalfUpDecimal("-2.5", 0), "-3")
  assert.equal(roundHalfUpDecimal("45.833333", 2), "45.83")
  moneyError("INVALID_DECIMAL", () => roundHalfUpDecimal("1e3"))
  moneyError("INVALID_SCALE", () => roundHalfUpDecimal("1.005", -1))
})

test("allocateMoney conserves total with deterministic last-recipient residual", () => {
  const parts = allocateMoney(moneyFromMinor("100"), ["3333", "3333", "3334"])
  assert.deepEqual(parts.map((p) => p.amountMinor), ["33", "33", "34"])
  assert.equal(parts.reduce((sum, p) => sum + BigInt(p.amountMinor), BigInt(0)), BigInt(100))

  const tenths = allocateMoney(moneyFromMinor("1000"), ["5000", "3000", "2000"])
  assert.deepEqual(tenths.map((p) => p.amountMinor), ["500", "300", "200"])

  const negative = allocateMoney(moneyFromMinor("-100"), [BigInt(5000), BigInt(5000)])
  assert.deepEqual(negative.map((p) => p.amountMinor), ["-50", "-50"])
  assert.equal(negative.reduce((sum, p) => sum + BigInt(p.amountMinor), BigInt(0)), -BigInt(100))

  moneyError("INVALID_WEIGHT_SUM", () => allocateMoney(moneyFromMinor("100"), ["5000", "4999"]))
  moneyError("INVALID_WEIGHT", () => allocateMoney(moneyFromMinor("100"), ["01", "9999"]))
  moneyError("INVALID_WEIGHT", () => allocateMoney(moneyFromMinor("100"), ["-1", "10001"]))
})

test("local date and instant parsing: strict formats and Jakarta +07:00 only", () => {
  assert.deepEqual(parseLocalDate("2028-02-29"), { year: 2028, month: 2, day: 29 })
  calendarError("INVALID_DATE", () => parseLocalDate("2028-02-30"))
  calendarError("INVALID_DATE", () => parseLocalDate("2027-02-29"))
  calendarError("INVALID_DATE_FORMAT", () => parseLocalDate("2028-2-09"))
  calendarError("INVALID_DATE_FORMAT", () => parseLocalDate(20281125))

  const instant = parseJakartaInstant("2026-11-25T12:00:00+07:00")
  assert.equal(instant.offset, "+07:00")
  assert.equal(instant.epochMs, Date.UTC(2026, 10, 25, 5, 0, 0))
  const badInstants: Array<[string, string]> = [
    ["2026-11-25T12:00:00Z", "INVALID_INSTANT_FORMAT"],
    ["2026-11-25T12:00:00+00:00", "INVALID_INSTANT_FORMAT"],
    ["2026-11-25T25:00:00+07:00", "INVALID_INSTANT"],
    ["2028-02-30T00:00:00+07:00", "INVALID_DATE"],
  ]
  for (const [bad, code] of badInstants) {
    calendarError(code, () => parseJakartaInstant(bad))
  }
})

test("leap, month length, EOM and addMonths clamp policies", () => {
  assert.equal(isLeapYear(2028), true)
  assert.equal(isLeapYear(2027), false)
  assert.equal(isLeapYear(2000), true)
  assert.equal(isLeapYear(1900), false)
  assert.equal(daysInMonth(2028, 2), 29)
  assert.equal(daysInMonth(2027, 2), 28)
  assert.equal(daysInMonth(2028, 4), 30)
  assert.equal(daysInMonth(2028, 1), 31)
  assert.equal(endOfMonth("2028-02-15"), "2028-02-29")
  assert.equal(endOfMonth("2027-02-15"), "2027-02-28")
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29")
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28")
  assert.equal(addMonths("2028-01-31", 13), "2029-02-28")
})

test("half-open periods: start included, end excluded, no gap at fiscal rollover", () => {
  const july = makePeriod("2026-07-01", "2026-08-01")
  assert.equal(containsDate(july, "2026-07-01"), true)
  assert.equal(containsDate(july, "2026-07-31"), true)
  assert.equal(containsDate(july, "2026-08-01"), false)
  assert.equal(containsDate(july, "2026-06-30"), false)
  const rollover = makePeriod("2029-06-30", "2029-07-01")
  assert.equal(containsDate(rollover, "2029-06-30"), true)
  assert.equal(containsDate(rollover, "2029-07-01"), false)
  calendarError("INVALID_PERIOD", () => makePeriod("2026-08-01", "2026-07-01"))
  calendarError("INVALID_PERIOD", () => makePeriod("2026-07-01", "2026-07-01"))
})

test("fiscal label uses explicit July context; season authority never inferred", () => {
  assert.equal(fiscalYearLabel("2026-11-25", ctx), "2026/2027")
  assert.equal(fiscalYearLabel("2026-06-30", ctx), "2025/2026")
  assert.equal(fiscalYearLabel("2026-07-01", ctx), "2026/2027")

  const resolved = fiscalPeriod("2026-11-25", { fiscalYearStartMonth: 7, resolvedSeasonLabel: "AUTH_CONTEXT" })
  assert.equal(resolved.label, "2026/2027")
  assert.equal(resolved.startDate, "2026-07-01")
  assert.equal(resolved.endDateExclusive, "2027-07-01")
  assert.equal(resolved.seasonLabel, "AUTH_CONTEXT")
  assert.equal(resolved.seasonAuthority, "RESOLVED_CONTEXT")

  const inferred = fiscalPeriod("2026-11-25", ctx)
  assert.equal(inferred.seasonLabel, null)
  assert.equal(inferred.seasonAuthority, "NONE")
  calendarError("UNSUPPORTED_FISCAL_START", () => fiscalYearLabel("2026-11-25", { fiscalYearStartMonth: 1 }))
})

test("both allocators validate total DTO strictly: no USD/scale9/implicit conversion", () => {
  const badTotals: Array<[unknown, string]> = [
    [{ amountMinor: "100", currency: "USD", scale: 2 }, "UNSUPPORTED_CURRENCY"],
    [{ amountMinor: "100", currency: "IDR", scale: 9 }, "UNSUPPORTED_SCALE"],
    [1, "INVALID_MONEY_TYPE"],
    [{ amountMinor: "1.0", currency: "IDR", scale: 2 }, "INVALID_MINOR_UNIT"],
  ]
  for (const [total, code] of badTotals) {
    moneyError(code, () => allocateMoney(total as never, [1, 1]))
    moneyError(code, () => allocateResidual(total as never, [1, 1]))
  }
})

test("residual goes to deterministic LAST POSITIVE recipient, never a zero weight", () => {
  const bps = allocateMoney(moneyFromMinor("1"), [5000, 5000, 0])
  assert.deepEqual(bps.map((p) => p.amountMinor), ["0", "1", "0"])
  assert.equal(bps.reduce((s, p) => s + BigInt(p.amountMinor), BigInt(0)), BigInt(1))

  const interior = allocateResidual(moneyFromMinor("1"), [1, 0, 1, 0])
  assert.deepEqual(interior.map((p) => p.amountMinor), ["0", "0", "1", "0"])

  const signed = allocateResidual(moneyFromMinor("-100"), [1, 1, 0])
  assert.deepEqual(signed.map((p) => p.amountMinor), ["-50", "-50", "0"])
  assert.equal(signed.reduce((s, p) => s + BigInt(p.amountMinor), BigInt(0)), -BigInt(100))

  moneyError("INVALID_WEIGHT_SUM", () => allocateResidual(moneyFromMinor("1"), [0, 0]))
  moneyError("INVALID_WEIGHT_SUM", () => allocateMoney(moneyFromMinor("1"), [0, 0, 0]))
})

test("millisecond precision is preserved exactly or explicitly rejected", () => {
  const base = Date.UTC(2026, 10, 25, 5, 0, 0, 0)
  const one = parseInstant("2026-11-25T12:00:00.001+07:00")
  const late = parseJakartaInstant("2026-11-25T12:00:00.999+07:00")
  assert.equal(one.millisecond, 1)
  assert.equal(late.millisecond, 999)
  assert.equal(one.epochMs, base + 1)
  assert.equal(late.epochMs, base + 999)
  assert.notEqual(one.epochMs, late.epochMs)
  assert.equal(parseJakartaInstant("2026-11-25T12:00:00+07:00").epochMs, base)
  calendarError("UNSUPPORTED_INSTANT_PRECISION", () => parseInstant("2026-11-25T12:00:00.0001+07:00"))
})

test("resolvePeriod validates explicit season context; no object pass-through or authority claim", () => {
  const none = resolvePeriod("2026-11-25T12:00:00+07:00", ctx)
  assert.equal(none.seasonId, null)
  assert.equal(none.seasonAuthority, "NONE")

  const authorized = resolvePeriod("2026-11-25T12:00:00+07:00", {
    fiscalYearStartMonth: 7,
    resolvedSeasonId: "SEASON-42",
    resolvedSeasonLabel: "2026/2027",
  })
  assert.equal(authorized.seasonId, "SEASON-42")
  assert.equal(authorized.seasonAuthority, "RESOLVED_CONTEXT")

  calendarError("INVALID_SEASON_CONTEXT", () =>
    resolvePeriod("2026-11-25T12:00:00+07:00", { fiscalYearStartMonth: 7, resolvedSeasonId: { arbitrary: "object" } }))
  calendarError("INVALID_SEASON_CONTEXT", () =>
    resolvePeriod("2026-11-25T12:00:00+07:00", { fiscalYearStartMonth: 7, resolvedSeasonId: "  " }))
  calendarError("INVALID_SEASON_CONTEXT", () =>
    resolvePeriod("2026-11-25T12:00:00+07:00", { fiscalYearStartMonth: 7, resolvedSeasonLabel: { arbitrary: "object" } }))
})

test("MoneyDTO rejects unknown/nested/ciphertext keys with UNKNOWN_MONEY_FIELD", () => {
  for (const canary of ["salary_enc", "_enc", "ciphertext", "extra", "amount"]) {
    moneyError("UNKNOWN_MONEY_FIELD", () => parseMoney({
      amountMinor: "100", currency: "IDR", scale: 2,
      [canary]: { salary_enc: "CANARY" },
    }))
  }
  // Existing precise codes are preserved when the key set is exact.
  moneyError("UNSUPPORTED_CURRENCY", () => parseMoney({ amountMinor: "100", currency: "USD", scale: 2 }))
  moneyError("UNSUPPORTED_SCALE", () => parseMoney({ amountMinor: "100", currency: "IDR", scale: 9 }))
  moneyError("INVALID_MINOR_UNIT", () => parseMoney({ amountMinor: "1.00", currency: "IDR", scale: 2 }))
})

test("parseMoney returns a fresh normalized object; reordering stays equivalent", () => {
  const reordered = { scale: 2 as const, currency: "IDR" as const, amountMinor: "100" }
  const parsed = parseMoney(reordered)
  assert.notStrictEqual(parsed, reordered)
  assert.deepEqual(Object.keys(parsed), ["amountMinor", "currency", "scale"])
  assert.equal(JSON.stringify(parsed), '{"amountMinor":"100","currency":"IDR","scale":2}')

  reordered.amountMinor = "999"
  assert.equal(parsed.amountMinor, "100")
  assert.equal(JSON.stringify(parsed), JSON.stringify(parseMoney({ amountMinor: "100", currency: "IDR", scale: 2 })))
  assert.ok(!JSON.stringify(parsed).includes("CANARY"))
})

test("caller mutation after validation cannot change normalized event or serialized output", () => {
  const rawEvent: Record<string, unknown> = {
    eventId: "DTO-E1",
    sourceKind: "TEMPLATE_PRD",
    sourceLabel: "QA",
    sourceRef: "QA-1",
    clubId: "C1",
    seasonId: "S1",
    effectiveDate: "2026-07-01",
    cashClass: "OPERATING",
    flowKind: "CASH_IN",
    amount: { scale: 2 as const, currency: "IDR" as const, amountMinor: "1000" },
    revenue: false,
    scrNumerator: false,
    scrDenominator: false,
    assumptions: [{
      id: "A", version: "v1", value: 1, sourceLabel: "QA", decisionRef: "D1",
    }],
  }
  const validated = validateContractEvent(rawEvent)
  assert.equal(validated.ok, true)
  const event = (validated as { event: Record<string, unknown> }).event
  const before = serializeForRole(event, "OWN")

  ;(rawEvent.amount as Record<string, unknown>).amountMinor = "999999"
  const after = serializeForRole(event, "OWN")
  assert.deepEqual(after, before)
  assert.equal((event.amount as Record<string, unknown>).amountMinor, "1000")
  assert.ok(!JSON.stringify(before).includes("999999"))

  const canaryEvent = { ...rawEvent, amount: {
    amountMinor: "1000", currency: "IDR", scale: 2, salary_enc: "CANARY",
  } }
  assert.equal(validateContractEvent(canaryEvent).ok, false)
})
