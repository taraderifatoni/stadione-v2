// OwnerRep worker D6 — W07 independent boundary/adversarial fixtures.
//
// Scope: independent hardcoded expectations for the defects reproduced in
// docs/execution/OWNER_REP_W07_REPRO.log and the bounded corrections listed in
// docs/execution/OWNER_REP_W07_CONTRACT_AUDIT.md:13-30. No helper under test is
// used to produce an expected value; every expected literal is written by hand.
// Rejections assert a specific documented error code, never "any exception".
//
// Model: free opencode-go/hy4-flash-free. No fallback, no ACK, no UI/DB/runtime/
// deploy/provider/payment call, no paid spend, no real secret or real club data.
// Import of the three W07 modules may be blocked until PM/D1 integration; if so
// this file fails loudly (it is reported honestly, not rewritten or skipped).
// Optional helpers are resolved lazily so a missing name fails only its own test.

import test from "node:test"
import assert from "node:assert/strict"
import * as contracts from "../../src/lib/juara/w07/contracts.ts"
import * as moneyMod from "../../src/lib/juara/w07/money.ts"
import * as calendarMod from "../../src/lib/juara/w07/calendar.ts"

type AnyRec = Record<string, unknown>
type Fn = (...args: any[]) => any

const helper = (mod: AnyRec, names: string[]): Fn => {
  for (const name of names) {
    const candidate = mod[name]
    if (typeof candidate === "function") return candidate as Fn
  }
  throw new Error(`W07 boundary helper missing; expected one of: ${names.join(" | ")}`)
}

const validateContractEvent = helper(contracts as AnyRec, ["validateContractEvent"]) as (v: unknown) => any
const canonicalEventBytes = helper(contracts as AnyRec, ["canonicalEventBytes"]) as (e: any) => Uint8Array
const eventFingerprint = helper(contracts as AnyRec, ["eventFingerprint"]) as (e: any) => string
const validateInstallmentIdentity = helper(contracts as AnyRec, ["validateInstallmentIdentity"]) as (e: any[]) => any[]
const serializeForRole = helper(contracts as AnyRec, ["serializeForRole", "redactForRole", "serializeDtoForRole"]) as (e: any, role: string) => AnyRec

const allocateResidual = helper(moneyMod as AnyRec, ["allocateResidual"]) as (total: any, weights: any[]) => any[]
const allocateMoney = helper(moneyMod as AnyRec, ["allocateMoney"]) as (total: any, weights: any[]) => any[]
const moneyFromMinor = helper(moneyMod as AnyRec, ["moneyFromMinor"]) as (minor: string) => AnyRec

const parseInstant = helper(calendarMod as AnyRec, ["parseInstant", "parseJakartaInstant"]) as (v: unknown) => AnyRec
const resolvePeriod = helper(calendarMod as AnyRec, ["resolvePeriod"]) as (instant: unknown, ctx: unknown) => AnyRec
const fiscalPeriod = helper(calendarMod as AnyRec, ["fiscalPeriod"]) as (date: unknown, ctx: unknown) => AnyRec

const clone = <T>(value: T): T => structuredClone(value)
const issueCodes = (result: any): string[] => (result?.ok ? [] : (result?.issues ?? []).map((i: any) => i.code))

/** Capture a thrown error's explicit `code`; a bare exception has code undefined. */
function thrownCode(fn: () => unknown): unknown {
  try {
    fn()
    return undefined
  } catch (err) {
    if (err && typeof err === "object" && "code" in (err as AnyRec)) return (err as AnyRec).code
    return undefined
  }
}

const expectCode = (code: string, fn: () => unknown): void => {
  const observed = thrownCode(fn)
  assert.equal(observed, code, `expected explicit error code ${code}, observed ${JSON.stringify(observed)}`)
}

const expectIssueCode = (code: string, result: any): void => {
  assert.equal(result?.ok, false, `expected validation failure containing ${code}`)
  const observed = issueCodes(result)
  assert.ok(observed.includes(code), `expected issue code ${code}; observed ${JSON.stringify(observed)}`)
}

const partsOf = (list: any[]): string[] => list.map((p) => String(p.amountMinor))

const SENSITIVE_KEY = /(_enc|salary|gaji|signing_fee|pph|pnl|equity|sponsor_contract_value|token|connectionstring|ciphertext)/i
const assertNoSensitive = (node: unknown, forbidden: string[], where: string): void => {
  if (node === null || typeof node !== "object") {
    if (typeof node === "string") {
      for (const value of forbidden) {
        assert.equal(node.includes(value), false, `${where}: leaked sensitive value ${value}`)
      }
    }
    return
  }
  if (Array.isArray(node)) {
    node.forEach((item, i) => assertNoSensitive(item, forbidden, `${where}[${i}]`))
    return
  }
  for (const [key, value] of Object.entries(node as AnyRec)) {
    assert.equal(SENSITIVE_KEY.test(key), false, `${where}: forbidden key ${key}`)
    assertNoSensitive(value, forbidden, `${where}.${key}`)
  }
}

const moneyDto = (amountMinor: string): AnyRec => ({ amountMinor, currency: "IDR", scale: 2 })

const baseAssumption = (overrides: AnyRec = {}): AnyRec => ({
  id: "BD-ASS-01",
  version: "w07-money-calendar-v1",
  value: "BAND_58_04",
  sourceLabel: "TEMPLATE_PRD",
  decisionRef: "BD-DEC-01",
  ...overrides,
})

// Base amount is a whole-rupiah minor value so the versioned cash policy does
// not make the baseline fixture invalid; Rp1,234,567.00 = "123456700".
const baseEvent = (overrides: AnyRec = {}): AnyRec => ({
  eventId: "BD-EVT-000",
  sourceKind: "TEMPLATE_PRD",
  sourceLabel: "TEMPLATE_PRD",
  sourceRef: "BD-REF-01",
  clubId: "BD-CLUB-01",
  seasonId: "BD-SEASON-2026-27",
  effectiveDate: "2026-07-01",
  cashClass: "OPERATING",
  flowKind: "CASH_IN",
  amount: moneyDto("123456700"),
  revenue: false,
  scrNumerator: false,
  scrDenominator: false,
  assumptions: [baseAssumption()],
  ...overrides,
})

const mustEvent = (overrides: AnyRec = {}): any => {
  const result = validateContractEvent(baseEvent(overrides))
  assert.equal(result?.ok, true, `base fixture must validate; observed ${JSON.stringify(issueCodes(result))}`)
  return result.event as AnyRec
}

const reversedTop = (event: any): any => ({
  assumptions: event.assumptions,
  scrDenominator: event.scrDenominator,
  scrNumerator: event.scrNumerator,
  revenue: event.revenue,
  amount: event.amount,
  flowKind: event.flowKind,
  cashClass: event.cashClass,
  effectiveDate: event.effectiveDate,
  seasonId: event.seasonId,
  clubId: event.clubId,
  sourceRef: event.sourceRef,
  sourceLabel: event.sourceLabel,
  sourceKind: event.sourceKind,
  eventId: event.eventId,
})

const reversedNested = (event: any): any => ({
  ...reversedTop(event),
  amount: { scale: event.amount.scale, currency: event.amount.currency, amountMinor: event.amount.amountMinor },
  assumptions: event.assumptions.map((a: AnyRec) => ({
    decisionRef: a.decisionRef,
    sourceLabel: a.sourceLabel,
    value: a.value,
    version: a.version,
    id: a.id,
  })),
})

// ---------------------------------------------------------------------------
// A. Strict assumption schema — missing/empty value and provenance, non-primitive
//    or canary-bearing values, unknown nested keys. Expected code for every
//    assumption-schema violation is INVALID_ASSUMPTIONS.
// ---------------------------------------------------------------------------

test("BD-ASS-01 assumption value is required; missing value is rejected", () => {
  const missing = baseAssumption()
  delete missing.value
  expectIssueCode("INVALID_ASSUMPTIONS", validateContractEvent(baseEvent({ assumptions: [missing] })))
})

test("BD-ASS-02 empty or whitespace provenance is rejected per field", () => {
  for (const key of ["id", "version", "sourceLabel", "decisionRef"]) {
    for (const empty of ["", "   "]) {
      expectIssueCode(
        "INVALID_ASSUMPTIONS",
        validateContractEvent(baseEvent({ assumptions: [baseAssumption({ [key]: empty })] })),
      )
    }
  }
})

test("BD-ASS-03 non-primitive or non-finite assumption values are rejected", () => {
  const rejected: unknown[] = [
    { amountMinor: "1000", salary_enc: "BD-CIPHER" }, // object / money-shaped
    ["1000", "BD-CIPHER"], // array
    { _enc: "BD-CIPHER" }, // nested canary object
    null,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]
  for (const value of rejected) {
    expectIssueCode("INVALID_ASSUMPTIONS", validateContractEvent(baseEvent({ assumptions: [baseAssumption({ value })] })))
  }
  // Explicit positive controls: finite primitives stay valid.
  for (const value of ["BAND_58_04", 5980, true]) {
    const result = validateContractEvent(baseEvent({ assumptions: [baseAssumption({ value })] }))
    assert.equal(result?.ok, true, `finite primitive ${String(value)} must validate`)
  }
})

test("BD-ASS-04 unknown nested assumption keys (_enc/salary canaries) are rejected", () => {
  for (const canary of [{ salary_enc: "BD-NESTED-SECRET" }, { _enc: "BD-NESTED-SECRET" }, { salary: 200000000 }]) {
    expectIssueCode(
      "INVALID_ASSUMPTIONS",
      validateContractEvent(baseEvent({ assumptions: [baseAssumption({ ...canary })] })),
    )
  }
})

// ---------------------------------------------------------------------------
// B. Redaction/role boundary. Nested canaries are injected at runtime after a
//    valid base event; every role must project an explicit fresh nested DTO.
// ---------------------------------------------------------------------------

const ROLES = ["OWN", "CEO", "FIN", "SPO", "COA", "SEC"]

test("BD-RED-01 nested canaries are absent for every documented role; projection is fresh", () => {
  const event = clone(mustEvent())
  const forbidden = ["BD-SECRET-VALUE", "BD-NESTED-SECRET", "BD-CIPHERTEXT", "BD-TOP-SECRET"]
  event.assumptions[0].value = { amountMinor: "BD-SECRET-VALUE", salary_enc: "BD-NESTED-SECRET" }
  event.assumptions[0].salary_enc = "BD-NESTED-SECRET"
  event._enc = "BD-TOP-SECRET"
  event.value = { salary_enc: "BD-CIPHERTEXT" }

  for (const role of ROLES) {
    const out = serializeForRole(event, role)
    assert.equal("salary_enc" in out, false, `${role}: nested salary_enc must be absent`)
    assertNoSensitive(out, forbidden, `${role}`)
  }

  // Fresh nested projection: mutating the source after serialization cannot
  // mutate an already returned DTO (no shared assumptions array/object).
  const snapshot = clone(mustEvent())
  const projected = serializeForRole(snapshot, "OWN")
  const before = JSON.stringify(projected)
  snapshot.assumptions[0].value = "BD-MUTATED-AFTER-SERIALIZE"
  assert.equal(JSON.stringify(projected), before, "OWN projection must not alias source assumptions")
})

test("BD-RED-02 unknown runtime role is rejected with an explicit UNSUPPORTED_ROLE code", () => {
  const event = mustEvent()
  let denial: AnyRec | null = null
  try {
    const out = serializeForRole(event, "UNKNOWN_ROLE")
    denial = out && typeof out === "object" ? (out as AnyRec) : { value: out }
  } catch (err) {
    denial = err && typeof err === "object" ? (err as AnyRec) : {}
  }
  const code = denial?.code ?? denial?.reason ?? denial?.errorCode
  assert.equal(code, "UNSUPPORTED_ROLE", `expected explicit UNSUPPORTED_ROLE denial, observed ${JSON.stringify(code)}`)
  if ("denied" in (denial ?? {})) assert.equal(denial?.denied, true)
})

test("BD-RED-03 denied roles get no amount and no mirrored amount in policy values", () => {
  const secretAmount = "123456700"
  const event = clone(mustEvent())
  event.assumptions[0].value = secretAmount // same money value hidden in policy metadata

  for (const role of ["SPO", "COA", "SEC"]) {
    const out = serializeForRole(event, role)
    assert.equal("amount" in out, false, `${role}: amount key must be absent`)
    assert.equal(JSON.stringify(out).includes(secretAmount), false, `${role}: mirrored amount must not survive`)
  }
  const own = serializeForRole(event, "OWN")
  assert.equal("amount" in own, true, "OWN: amount key must be present")
})

// ---------------------------------------------------------------------------
// C. Canonical identity. Object key order (top level and nested) is never part
//    of identity; arrays are ordered sequences; real value changes conflict.
// ---------------------------------------------------------------------------

const fingerprint = (e: AnyRec): string => eventFingerprint(e)
const bytesHex = (e: any): string => Buffer.from(canonicalEventBytes(e)).toString("hex")

test("BD-CAN-01 top-level key reorder yields identical fingerprint and bytes", () => {
  const a = mustEvent()
  const b = reversedTop(clone(a))
  assert.equal(fingerprint(a), fingerprint(b))
  assert.equal(bytesHex(a), bytesHex(b))
  const issues = validateInstallmentIdentity([a, b])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "DUPLICATE_EVENT_IDENTITY")
  assert.equal(issues[0].path, "eventId:BD-EVT-000")
  assert.notEqual(issues[0].code, "CONFLICTING_REPLAY")
})

test("BD-CAN-02 nested key reorder (amount DTO + assumption) preserves identity", () => {
  const a = mustEvent()
  const b = reversedNested(clone(a))
  assert.equal(fingerprint(a), fingerprint(b))
  assert.equal(bytesHex(a), bytesHex(b))
  const issues = validateInstallmentIdentity([a, b])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "DUPLICATE_EVENT_IDENTITY")
})

test("BD-CAN-03 real amount and effectiveDate changes are CONFLICTING_REPLAY", () => {
  const original = mustEvent()
  const amountChanged = mustEvent({ amount: moneyDto("200000000") })
  const dateChanged = mustEvent({ effectiveDate: "2026-08-01" })

  const amountIssues = validateInstallmentIdentity([original, amountChanged])
  assert.equal(amountIssues.length, 1)
  assert.equal(amountIssues[0].code, "CONFLICTING_REPLAY")
  assert.equal(amountIssues[0].path, "eventId:BD-EVT-000")

  const dateIssues = validateInstallmentIdentity([original, dateChanged])
  assert.equal(dateIssues.length, 1)
  assert.equal(dateIssues[0].code, "CONFLICTING_REPLAY")
  assert.notEqual(fingerprint(original), fingerprint(amountChanged))
  assert.notEqual(fingerprint(original), fingerprint(dateChanged))
})

test("BD-CAN-04 unsupported extra top-level key: ignored for identity, rejected by strict schema", () => {
  const base = mustEvent()
  const withExtra = { ...base, __transport_hint: "BD-IGNORED" }
  assert.equal(fingerprint(base), fingerprint(withExtra), "extra transport keys must not affect identity")
  assert.equal(bytesHex(base), bytesHex(withExtra))
  // Documented policy: strict top-level schema rejects unsupported keys.
  expectIssueCode("UNKNOWN_FIELD", validateContractEvent(withExtra))
})

test("BD-CAN-05 array order is significant; installments are an identity set", () => {
  const ab = mustEvent({
    assumptions: [baseAssumption({ id: "BD-A" }), baseAssumption({ id: "BD-B" })],
  })
  const ba = mustEvent({
    assumptions: [baseAssumption({ id: "BD-B" }), baseAssumption({ id: "BD-A" })],
  })
  // Arrays are ordered sequences, so swapping assumptions is a real payload change.
  assert.notEqual(fingerprint(ab), fingerprint(ba))
  const issues = validateInstallmentIdentity([ab, ba])
  assert.equal(issues.length, 1)
  assert.equal(issues[0].code, "CONFLICTING_REPLAY")

  // The installment collection itself is a set keyed by eventId: order of two
  // distinct events does not matter and produces no issues.
  const first = mustEvent({ eventId: "BD-EVT-ORD-A" })
  const second = mustEvent({ eventId: "BD-EVT-ORD-B" })
  assert.deepEqual(validateInstallmentIdentity([first, second]).map((i) => i.code), [])
  assert.deepEqual(validateInstallmentIdentity([second, first]).map((i) => i.code), [])
})

// ---------------------------------------------------------------------------
// D. Allocator boundary. No implicit currency/scale conversion; residual goes
//    to the last positive-weight recipient, never to a zero-weight recipient.
// ---------------------------------------------------------------------------

test("BD-ALL-01 both allocators reject USD with explicit UNSUPPORTED_CURRENCY", () => {
  const usd = { amountMinor: "100", currency: "USD", scale: 2 }
  expectCode("UNSUPPORTED_CURRENCY", () => allocateResidual(usd, [1, 1]))
  expectCode("UNSUPPORTED_CURRENCY", () => allocateMoney(usd, [5000, 5000]))
})

test("BD-ALL-02 both allocators reject scale 9 with explicit UNSUPPORTED_SCALE", () => {
  const scale9 = { amountMinor: "100", currency: "IDR", scale: 9 }
  expectCode("UNSUPPORTED_SCALE", () => allocateResidual(scale9, [1, 1]))
  expectCode("UNSUPPORTED_SCALE", () => allocateMoney(scale9, [5000, 5000]))
})

test("BD-ALL-03 trailing zero-weight recipient never receives the residual", () => {
  assert.deepEqual(partsOf(allocateResidual("100", [5000, 5000, 0])), ["50", "50", "0"])
  assert.deepEqual(partsOf(allocateMoney("100", [5000, 5000, 0])), ["50", "50", "0"])
  // Non-divisible total: residual must land on a positive-weight recipient.
  assert.deepEqual(partsOf(allocateResidual("1", [5000, 5000, 0])), ["0", "1", "0"])
  assert.deepEqual(partsOf(allocateMoney("1", [5000, 5000, 0])), ["0", "1", "0"])
})

test("BD-ALL-04 interior zero-weight recipient stays exactly zero", () => {
  assert.deepEqual(partsOf(allocateResidual("100", [5000, 0, 5000])), ["50", "0", "50"])
  assert.deepEqual(partsOf(allocateMoney("100", [5000, 0, 5000])), ["50", "0", "50"])
})

test("BD-ALL-05 signed totals conserve sign and still skip zero-weight recipients", () => {
  assert.deepEqual(partsOf(allocateResidual("-100", [5000, 5000, 0])), ["-50", "-50", "0"])
  assert.deepEqual(partsOf(allocateMoney("-100", [5000, 5000, 0])), ["-50", "-50", "0"])
})

test("BD-ALL-06 all-zero weights are rejected with INVALID_WEIGHT_SUM", () => {
  expectCode("INVALID_WEIGHT_SUM", () => allocateResidual("100", [0, 0, 0]))
  expectCode("INVALID_WEIGHT_SUM", () => allocateMoney("100", [0, 0, 0]))
})

// ---------------------------------------------------------------------------
// E. Cash minor policy (versioned event policy, NOT generic money arithmetic).
// ---------------------------------------------------------------------------

test("BD-CAS-01 CASH_IN/CASH_OUT minor 1 is rejected with CASH_FRACTION_REJECTED", () => {
  expectIssueCode("CASH_FRACTION_REJECTED", validateContractEvent(
    baseEvent({ flowKind: "CASH_IN", amount: moneyDto("1") }),
  ))
  expectIssueCode("CASH_FRACTION_REJECTED", validateContractEvent(
    baseEvent({ flowKind: "CASH_OUT", amount: moneyDto("1") }),
  ))
  // Whole-rupiah cash control: minor % 100 === 0 is accepted.
  assert.equal(validateContractEvent(baseEvent({ amount: moneyDto("100") }))?.ok, true)
})

test("BD-CAS-02 NON_CASH and DERIVED_ONLY exact fractional amounts stay allowed", () => {
  const derivedMinor = "4583333333" // 45,833,333.33 — a derived display amount, not cash
  assert.equal(validateContractEvent(baseEvent({ flowKind: "NON_CASH", amount: moneyDto(derivedMinor) }))?.ok, true)
  assert.equal(validateContractEvent(baseEvent({
    sourceKind: "DERIVED_ONLY", flowKind: "NON_CASH", amount: moneyDto("1"),
  }))?.ok, true)
  // Generic money arithmetic is not subject to the cash whole-rupiah policy.
  assert.equal(moneyFromMinor("1").amountMinor, "1")
  expectIssueCode("CASH_FRACTION_REJECTED", validateContractEvent(
    baseEvent({ sourceKind: "DERIVED_ONLY", flowKind: "CASH_IN", amount: moneyDto(derivedMinor) }),
  ))
})

// ---------------------------------------------------------------------------
// F. Calendar/context fidelity: accepted milliseconds are never discarded.
// ---------------------------------------------------------------------------

test("BD-CAL-01 .001 and .999 have exact independent epoch constants", () => {
  // 2026-11-25T12:00:00+07:00 == 2026-11-25T05:00:00Z == 1795582800000.
  assert.equal(parseInstant("2026-11-25T12:00:00+07:00").epochMs, 1795582800000)
  assert.equal(parseInstant("2026-11-25T12:00:00.001+07:00").epochMs, 1795582800001)
  assert.equal(parseInstant("2026-11-25T12:00:00.999+07:00").epochMs, 1795582800999)

  const whole = 1795582800000
  const oneMs = 1795582800001
  const nineNineNineMs = 1795582800999
  const nextWhole = 1795582801000
  assert.equal(nineNineNineMs - oneMs, 998)
  assert.equal(nineNineNineMs + 1, nextWhole) // no 23:59:59-style double count
  assert.equal(parseInstant("2026-11-25T12:00:01+07:00").epochMs, nextWhole)
})

test("BD-CAL-02 millisecond fraction survives a midnight rollover", () => {
  // 2026-11-25T00:00:00+07:00 == 2026-11-24T17:00:00Z == 1795539600000.
  // 2026-11-26T00:00:00.001+07:00 == 2026-11-25T17:00:00.001Z == 1795626000001.
  assert.equal(parseInstant("2026-11-25T00:00:00+07:00").epochMs, 1795539600000)
  assert.equal(parseInstant("2026-11-26T00:00:00.001+07:00").epochMs, 1795626000001)
  assert.equal(1795626000001 - 1795539600000, 86400001) // 24 h + 1 ms, not 24 h
})

test("BD-CAL-03 unsupported sub-millisecond precision is explicitly rejected", () => {
  expectCode("UNSUPPORTED_INSTANT_PRECISION", () => parseInstant("2026-11-25T12:00:00.1234+07:00"))
})

test("BD-CAL-04 object/empty season id in context is rejected with INVALID_SEASON_CONTEXT", () => {
  const instant = "2026-11-25T12:00:00+07:00"
  expectCode("INVALID_SEASON_CONTEXT", () => resolvePeriod(instant, {
    fiscalYearStartMonth: 7,
    resolvedSeasonId: { arbitrary: "object" },
  }))
  expectCode("INVALID_SEASON_CONTEXT", () => resolvePeriod(instant, {
    fiscalYearStartMonth: 7,
    resolvedSeasonId: "   ",
  }))
})

test("BD-CAL-05 missing authority is explicit null/NONE, never inferred", () => {
  const instant = "2026-11-25T12:00:00+07:00"
  const noAuthority: AnyRec = resolvePeriod(instant, { fiscalYearStartMonth: 7 })
  assert.equal(noAuthority.seasonId, null)

  const period = fiscalPeriod("2026-11-25", { fiscalYearStartMonth: 7 })
  assert.equal(period.seasonLabel, null)
  assert.equal(period.seasonAuthority, "NONE")

  const resolved: AnyRec = resolvePeriod(instant, {
    fiscalYearStartMonth: 7,
    resolvedSeasonId: "BD-SEASON-RESOLVED",
  })
  assert.equal(resolved.seasonId, "BD-SEASON-RESOLVED")
})
