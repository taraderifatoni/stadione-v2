// OwnerRep worker D6 — W07 DTO/identity independent adversarial matrices.
//
// Scope (docs/execution/OWNER_REP_W07_BOUNDARY_AUDIT.md:13-21 + REPRO.log):
//   A. MoneyDTO exact keys / fresh projection; canaries, alias mutation, key order.
//   B. Serializer scalar object/array injection in EVERY allowed scalar field
//      across OWN/CEO/FIN/SPO/COA/SEC; malformed amount/assumptions; fresh refs.
//   C. Normalized identity: trimmed vs canonical eventId, replay classification,
//      controlled issue codes for malformed input (no incidental throw).
//
// Independence: every expected literal/code below is hardcoded by hand. No helper
// under test is used to derive an expected value. Rejections must carry an
// explicit, enumerated error code — a bare exception never counts as a pass.
// Expected codes are declared in docs/execution/rehearsals/w07/dto-expected.json.
//
// Model: free opencode-go/hy4-flash-free. No fallback, no ACK, no UI/DB/runtime/
// deploy/provider/payment call, no paid spend, no real secret or real club data.
// Import of contracts.ts/money.ts may be blocked until PM/D1 integration; if so
// this file fails loudly and is reported honestly, never skipped or rewritten.

import test from "node:test"
import assert from "node:assert/strict"
import * as contracts from "../../src/lib/juara/w07/contracts.ts"
import * as moneyMod from "../../src/lib/juara/w07/money.ts"

type AnyRec = Record<string, unknown>
type Fn = (...args: any[]) => any

const helper = (mod: AnyRec, names: string[]): Fn => {
  for (const name of names) {
    const candidate = mod[name]
    if (typeof candidate === "function") return candidate as Fn
  }
  throw new Error(`W07 DTO helper missing; expected one of: ${names.join(" | ")}`)
}

const validateContractEvent = helper(contracts as AnyRec, ["validateContractEvent"]) as (v: unknown) => any
const canonicalEventBytes = helper(contracts as AnyRec, ["canonicalEventBytes"]) as (e: any) => Uint8Array
const eventFingerprint = helper(contracts as AnyRec, ["eventFingerprint"]) as (e: any) => string
const validateInstallmentIdentity = helper(contracts as AnyRec, ["validateInstallmentIdentity"]) as (e: any[]) => any[]
const serializeForRole = helper(contracts as AnyRec, ["serializeForRole", "redactForRole", "serializeDtoForRole"]) as (e: any, role: string) => AnyRec
const parseMoney = helper(moneyMod as AnyRec, ["parseMoney"]) as (v: unknown) => AnyRec

const ROLES = ["OWN", "CEO", "FIN", "SPO", "COA", "SEC"] as const
const MONEY_AUTHORIZED = new Set<string>(["OWN", "CEO", "FIN"])

const CANARY = "D6_CANARY_SALARY_ENC"
const SECRET = "D6_SECRET_MINOR"
const SENSITIVE_KEY = /(_enc|salary|gaji|signing_fee|pph|pnl|equity|token|ciphertext)/i

const clone = <T>(value: T): T => structuredClone(value)
const issueCodes = (result: any): string[] => (result?.ok ? [] : (result?.issues ?? []).map((i: any) => i.code))

/** Explicit code only: a bare exception (no `code`) is never accepted. */
function thrownCode(fn: () => unknown): unknown {
  try {
    fn()
    return undefined
  } catch (err) {
    if (err && typeof err === "object" && "code" in (err as AnyRec)) return (err as AnyRec).code
    return undefined
  }
}

function expectExplicitCode(fn: () => unknown, codes: readonly string[], label: string): void {
  const observed = thrownCode(fn)
  assert.ok(
    typeof observed === "string" && codes.includes(observed),
    `${label}: expected explicit code in ${JSON.stringify(codes)}, observed ${JSON.stringify(observed)}`,
  )
}

function expectIssueCode(code: string, result: any, label: string): void {
  assert.equal(result?.ok, false, `${label}: expected validation failure containing ${code}`)
  const observed = issueCodes(result)
  assert.ok(observed.includes(code), `${label}: expected issue code ${code}; observed ${JSON.stringify(observed)}`)
}

/** Malformed identity input must yield issues, never an incidental throw. */
function identityIssues(events: any[], label: string): any[] {
  let result: any
  assert.doesNotThrow(() => { result = validateInstallmentIdentity(events) }, `${label}: incidental throw`)
  assert.ok(Array.isArray(result), `${label}: expected issue array, got ${typeof result}`)
  return result
}

function assertNoCanary(node: unknown, where: string): void {
  if (node === null || typeof node !== "object") {
    if (typeof node === "string") {
      assert.equal(node.includes(CANARY), false, `${where}: leaked canary value`)
      assert.equal(node.includes(SECRET), false, `${where}: leaked secret value`)
    }
    return
  }
  if (Array.isArray(node)) {
    node.forEach((item, i) => assertNoCanary(item, `${where}[${i}]`))
    return
  }
  for (const [key, value] of Object.entries(node as AnyRec)) {
    assert.equal(SENSITIVE_KEY.test(key), false, `${where}: forbidden key ${key}`)
    assertNoCanary(value, `${where}.${key}`)
  }
}

// ---------------------------------------------------------------------------
// Hardcoded fixtures (no helper is used to produce an expected value)
// ---------------------------------------------------------------------------

const moneyDto = (amountMinor = "123456700"): AnyRec => ({ amountMinor, currency: "IDR", scale: 2 })

const baseAssumption = (overrides: AnyRec = {}): AnyRec => ({
  id: "DT-ASS-01",
  version: "w07-money-calendar-v1",
  value: "BAND_58_04",
  sourceLabel: "TEMPLATE_PRD",
  decisionRef: "DT-DEC-01",
  ...overrides,
})

// Rp1,234,567.00 = "123456700": whole-rupiah minor, valid under the cash policy.
const baseEvent = (overrides: AnyRec = {}): AnyRec => ({
  eventId: "DT-EVT-000",
  sourceKind: "TEMPLATE_PRD",
  sourceLabel: "TEMPLATE_PRD",
  sourceRef: "DT-REF-01",
  clubId: "DT-CLUB-01",
  seasonId: "DT-SEASON-2026-27",
  effectiveDate: "2026-07-01",
  cashClass: "OPERATING",
  flowKind: "CASH_IN",
  amount: moneyDto(),
  revenue: false,
  scrNumerator: false,
  scrDenominator: false,
  assumptions: [baseAssumption()],
  ...overrides,
})

const mustValidate = (overrides: AnyRec = {}): AnyRec => {
  const result = validateContractEvent(baseEvent(overrides))
  assert.equal(result?.ok, true, `base fixture must validate; observed ${JSON.stringify(issueCodes(result))}`)
  return result.event as AnyRec
}

const reversed = (value: AnyRec): AnyRec => Object.fromEntries(Object.entries(value).reverse())
const objectCanary = (): AnyRec => ({ salary_enc: CANARY, amountMinor: SECRET })
const arrayCanary = (): unknown[] => [CANARY, { salary_enc: SECRET }]

// Explicit, enumerated code sets. The first entry is the canonical code this
// fixture contract requires; the others are the documented equivalent codes a
// shared PM/D1 validated projection may emit. A bare throw is never accepted.
// D1's implemented canonical code for exact-key MoneyDTO violations is
// UNKNOWN_MONEY_FIELD; the remaining entries are the previously documented
// explicit equivalents, retained so the contract stays integrable.
const MONEY_EXTRA_CODES = ["UNKNOWN_MONEY_FIELD", "INVALID_MONEY", "UNKNOWN_FIELD", "INVALID_MONEY_TYPE"] as const
// A mutated raw input can violate both the exact-key rule and the currency rule,
// so the explicit malformed-money set includes the canonical extra-key code too.
const MONEY_MALFORMED_CODES = ["UNKNOWN_MONEY_FIELD", "INVALID_MONEY", "INVALID_EVENT", "INVALID_SERIALIZATION_FIELD", "INVALID_MONEY_TYPE", "INVALID_MINOR_UNIT", "UNSUPPORTED_CURRENCY", "UNSUPPORTED_SCALE"] as const
const ASSUMPTION_MALFORMED_CODES = ["INVALID_ASSUMPTIONS", "INVALID_EVENT", "INVALID_SERIALIZATION_FIELD"] as const
const SERIALIZER_COMMON_CODES = ["INVALID_SERIALIZATION_FIELD", "INVALID_EVENT"] as const

const FIELD_CODES: Record<string, readonly string[]> = {
  eventId: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING"],
  sourceKind: [...SERIALIZER_COMMON_CODES, "INVALID_SOURCE_KIND"],
  sourceLabel: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING"],
  sourceRef: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING"],
  clubId: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING"],
  seasonId: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING"],
  effectiveDate: [...SERIALIZER_COMMON_CODES, "REQUIRED_STRING", "INVALID_DATE"],
  cashClass: [...SERIALIZER_COMMON_CODES, "INVALID_CASH_CLASS"],
  flowKind: [...SERIALIZER_COMMON_CODES, "INVALID_FLOW_KIND"],
  revenue: [...SERIALIZER_COMMON_CODES, "INVALID_BOOLEAN"],
  scrNumerator: [...SERIALIZER_COMMON_CODES, "INVALID_BOOLEAN"],
  scrDenominator: [...SERIALIZER_COMMON_CODES, "INVALID_BOOLEAN"],
  supersedes: [...SERIALIZER_COMMON_CODES, "INVALID_SUPERSEDES"],
}
const SCALAR_FIELDS = Object.keys(FIELD_CODES) // all 13 allowed scalar fields

// ===========================================================================
// A. MoneyDTO exact keys / fresh parse
// ===========================================================================

test("DT-MON-01 parseMoney rejects salary_enc extra key with an explicit code", () => {
  const bad = { ...moneyDto("100"), salary_enc: CANARY }
  expectExplicitCode(() => parseMoney(bad), MONEY_EXTRA_CODES, "DT-MON-01")
})

test("DT-MON-02 parseMoney rejects any _enc-flavoured extra key with an explicit code", () => {
  const bad = { ...moneyDto("100"), transfer_fee_capitalized_enc: CANARY }
  expectExplicitCode(() => parseMoney(bad), MONEY_EXTRA_CODES, "DT-MON-02")
})

test("DT-MON-03 parseMoney rejects a nested canary object with an explicit code", () => {
  const bad = { ...moneyDto("100"), nested: { salary_enc: CANARY, amountMinor: SECRET } }
  expectExplicitCode(() => parseMoney(bad), MONEY_EXTRA_CODES, "DT-MON-03")
})

test("DT-MON-04 parseMoney rejects an array-valued extra field with an explicit code", () => {
  const bad = { ...moneyDto("100"), extra: arrayCanary() }
  expectExplicitCode(() => parseMoney(bad), MONEY_EXTRA_CODES, "DT-MON-04")
})

test("DT-MON-05 validateContractEvent rejects nested money ciphertext with INVALID_MONEY", () => {
  const result = validateContractEvent(baseEvent({
    amount: { ...moneyDto("100"), salary_enc: CANARY, nested: { salary_enc: SECRET } },
  }))
  expectIssueCode("INVALID_MONEY", result, "DT-MON-05")
  assert.equal(JSON.stringify(result).includes(CANARY), false, "DT-MON-05: canary leaked into result")
  assert.equal(JSON.stringify(result).includes(SECRET), false, "DT-MON-05: nested secret leaked into result")
})

test("DT-MON-06 parseMoney returns a fresh exact-key DTO isolated from caller mutation", () => {
  const input = moneyDto("100")
  const parsed = parseMoney(input)
  assert.notStrictEqual(parsed, input, "DT-MON-06: parseMoney returned the caller's object reference")
  assert.deepEqual(Object.keys(parsed).sort(), ["amountMinor", "currency", "scale"])
  assert.deepEqual(parsed, { amountMinor: "100", currency: "IDR", scale: 2 })
  input.amountMinor = "999"
  input.currency = "USD"
  input.salary_enc = CANARY
  assert.deepEqual(parsed, { amountMinor: "100", currency: "IDR", scale: 2 }, "DT-MON-06: caller mutation changed parsed DTO")
})

test("DT-MON-07 caller mutation after validation cannot change normalized event or serialized output", () => {
  const input = baseEvent()
  const amountRef = input.amount as AnyRec
  const result = validateContractEvent(input)
  assert.equal(result?.ok, true, "DT-MON-07: base fixture must validate")
  const normalized = result.event as AnyRec
  const before = clone(normalized)
  amountRef.amountMinor = "999"
  amountRef.currency = "USD"
  amountRef.salary_enc = CANARY
  input.eventId = "DT-EVT-MUTATED"
  assert.deepEqual(normalized, before, "DT-MON-07: caller mutation changed normalized event")
  assert.deepEqual(normalized.amount, { amountMinor: "123456700", currency: "IDR", scale: 2 })

  // (a) The validated normalized DTO is the serialization subject. Mutating the
  // raw caller object afterwards must not alter its amount or expose canaries.
  const out = serializeForRole(normalized, "OWN")
  assert.deepEqual(out.amount, { amountMinor: "123456700", currency: "IDR", scale: 2 }, "DT-MON-07: normalized output amount changed")
  assertNoCanary(out, "DT-MON-07.normalizedOutput")

  // (b) The mutated raw input is genuinely invalid (USD + extra key). It must be
  // rejected with an explicit malformed-money code by every authorized role;
  // the rejection itself must never carry the canary or the secret minor.
  for (const role of ["OWN", "CEO", "FIN"] as const) {
    let threw = false
    let rejected: unknown
    try {
      serializeForRole(input, role)
    } catch (err) {
      threw = true
      rejected = err
    }
    assert.equal(threw, true, `DT-MON-07 ${role}: mutated invalid raw input must be rejected`)
    const code = (rejected as AnyRec).code
    assert.ok(
      typeof code === "string" && (MONEY_MALFORMED_CODES as readonly string[]).includes(code),
      `DT-MON-07 ${role}: expected explicit malformed-money code in ${JSON.stringify(MONEY_MALFORMED_CODES)}, observed ${JSON.stringify(code)}`,
    )
    const rejection = JSON.stringify(rejected)
    assert.equal(rejection.includes(CANARY), false, `DT-MON-07 ${role}: canary leaked in rejection`)
    assert.equal(rejection.includes(SECRET), false, `DT-MON-07 ${role}: secret minor leaked in rejection`)
  }
})

test("DT-MON-08 reordered legitimate money keys are equivalent in bytes, fingerprint and identity", () => {
  const a = baseEvent({ amount: { amountMinor: "100", currency: "IDR", scale: 2 } })
  const b = baseEvent({ amount: { scale: 2, amountMinor: "100", currency: "IDR" } })
  assert.deepEqual([...canonicalEventBytes(a)], [...canonicalEventBytes(b)])
  assert.equal(eventFingerprint(a), eventFingerprint(b))
  const issues = identityIssues([a, b], "DT-MON-08")
  assert.deepEqual(issues.map((i) => i.code), ["DUPLICATE_EVENT_IDENTITY"])
})

test("DT-MON-09 precise money error codes are preserved (USD/scale/minor/type)", () => {
  expectExplicitCode(() => parseMoney({ amountMinor: "100", currency: "USD", scale: 2 }), ["UNSUPPORTED_CURRENCY"], "DT-MON-09.usd")
  expectExplicitCode(() => parseMoney({ amountMinor: "100", currency: "IDR", scale: 9 }), ["UNSUPPORTED_SCALE"], "DT-MON-09.scale")
  expectExplicitCode(() => parseMoney({ amountMinor: "1.5", currency: "IDR", scale: 2 }), ["INVALID_MINOR_UNIT"], "DT-MON-09.minor")
  expectExplicitCode(() => parseMoney("100"), ["INVALID_MONEY_TYPE"], "DT-MON-09.type")
})

for (const role of ROLES) {
  test(`DT-MON-10 ${role} never receives amount ciphertext from a canary-polluted MoneyDTO`, () => {
    const input = baseEvent({ amount: { ...moneyDto("100"), salary_enc: CANARY } })
    let out: AnyRec | undefined
    try {
      out = serializeForRole(input, role)
    } catch (err) {
      const code = thrownCode(() => { throw err })
      assert.ok(
        typeof code === "string" && (MONEY_MALFORMED_CODES as readonly string[]).includes(code),
        `DT-MON-10 ${role}: expected explicit rejection code, observed ${JSON.stringify(code)}`,
      )
      return
    }
    assertNoCanary(out, `DT-MON-10.${role}`)
    if (MONEY_AUTHORIZED.has(role)) {
      assert.deepEqual(Object.keys(out!.amount as AnyRec).sort(), ["amountMinor", "currency", "scale"])
      assert.deepEqual(out!.amount, { amountMinor: "100", currency: "IDR", scale: 2 })
    } else {
      assert.equal(Object.hasOwn(out!, "amount"), false, `DT-MON-10 ${role}: restricted role received amount`)
    }
  })

  test(`DT-MON-11 ${role} strips unknown transport canary keys`, () => {
    const input = {
      ...baseEvent(),
      salary_enc: CANARY,
      transfer_fee_capitalized_enc: CANARY,
      nested: { salary_enc: SECRET },
    }
    let out: AnyRec | undefined
    try {
      out = serializeForRole(input, role)
    } catch (err) {
      const code = thrownCode(() => { throw err })
      assert.ok(
        typeof code === "string" && [...MONEY_MALFORMED_CODES, "UNKNOWN_FIELD"].includes(code),
        `DT-MON-11 ${role}: expected explicit rejection code, observed ${JSON.stringify(code)}`,
      )
      return
    }
    assertNoCanary(out, `DT-MON-11.${role}`)
  })

  test(`DT-MON-12 ${role} receives only authorized clean fields`, () => {
    const out = serializeForRole(baseEvent(), role)
    assertNoCanary(out, `DT-MON-12.${role}`)
    if (MONEY_AUTHORIZED.has(role)) {
      assert.deepEqual(Object.keys(out.amount as AnyRec).sort(), ["amountMinor", "currency", "scale"])
      assert.deepEqual(out.amount, { amountMinor: "123456700", currency: "IDR", scale: 2 })
    } else {
      assert.equal(Object.hasOwn(out, "amount"), false, `DT-MON-12 ${role}: restricted role received amount`)
    }
  })
}

// ===========================================================================
// B. Serializer scalar object/array injection across every role
// ===========================================================================

for (const field of SCALAR_FIELDS) {
  for (const role of ROLES) {
    test(`DT-SER-${field}-OBJ-${role} object canary in ${field} is rejected by ${role} with an explicit code`, () => {
      const input = baseEvent({ [field]: objectCanary() })
      expectExplicitCode(() => serializeForRole(input, role), FIELD_CODES[field], `DT-SER-${field}-OBJ-${role}`)
    })

    test(`DT-SER-${field}-ARR-${role} array canary in ${field} is rejected by ${role} with an explicit code`, () => {
      const input = baseEvent({ [field]: arrayCanary() })
      expectExplicitCode(() => serializeForRole(input, role), FIELD_CODES[field], `DT-SER-${field}-ARR-${role}`)
    })
  }
}

for (const role of ROLES) {
  test(`DT-SER-AMT-01-${role} non-object amount is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ amount: SECRET }), role), MONEY_MALFORMED_CODES, `DT-SER-AMT-01-${role}`)
  })

  test(`DT-SER-AMT-02-${role} array amount is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ amount: [moneyDto("100")] }), role), MONEY_MALFORMED_CODES, `DT-SER-AMT-02-${role}`)
  })

  test(`DT-SER-AMT-03-${role} canary-only amount is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ amount: { salary_enc: CANARY } }), role), MONEY_MALFORMED_CODES, `DT-SER-AMT-03-${role}`)
  })

  test(`DT-SER-ASS-01-${role} object instead of assumptions array is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ assumptions: { salary_enc: CANARY } }), role), ASSUMPTION_MALFORMED_CODES, `DT-SER-ASS-01-${role}`)
  })

  test(`DT-SER-ASS-02-${role} unknown key inside assumption is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ assumptions: [{ ...baseAssumption(), salary_enc: CANARY }] }), role), ASSUMPTION_MALFORMED_CODES, `DT-SER-ASS-02-${role}`)
  })

  test(`DT-SER-ASS-03-${role} object assumption value is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ assumptions: [baseAssumption({ value: objectCanary() })] }), role), ASSUMPTION_MALFORMED_CODES, `DT-SER-ASS-03-${role}`)
  })

  test(`DT-SER-ASS-04-${role} array assumption value is rejected with an explicit code`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent({ assumptions: [baseAssumption({ value: arrayCanary() })] }), role), ASSUMPTION_MALFORMED_CODES, `DT-SER-ASS-04-${role}`)
  })
}

test("DT-SER-REF-01 serialized assumptions are fresh and isolated from caller mutation", () => {
  const input = baseEvent()
  const out = serializeForRole(input, "OWN")
  const outAssumptions = out.assumptions as AnyRec[]
  const inAssumptions = input.assumptions as AnyRec[]
  assert.ok(Array.isArray(outAssumptions), "DT-SER-REF-01: assumptions must be an array")
  assert.notStrictEqual(outAssumptions[0], inAssumptions[0], "DT-SER-REF-01: serialized assumption aliases caller input")
  outAssumptions[0].id = "DT-MUTATED-BY-CALLER"
  assert.equal(inAssumptions[0].id, "DT-ASS-01", "DT-SER-REF-01: output mutation changed input")
  inAssumptions[0].id = "DT-MUTATED-AT-SOURCE"
  assert.equal(outAssumptions[0].id, "DT-MUTATED-BY-CALLER", "DT-SER-REF-01: input mutation changed output")
})

test("DT-SER-REF-02 serialized amount is fresh and isolated from caller mutation", () => {
  const input = baseEvent()
  const out = serializeForRole(input, "FIN")
  const outAmount = out.amount as AnyRec
  assert.notStrictEqual(outAmount, input.amount, "DT-SER-REF-02: serialized amount aliases caller input")
  outAmount.amountMinor = "999"
  assert.equal((input.amount as AnyRec).amountMinor, "123456700", "DT-SER-REF-02: output mutation changed input amount")
  ;(input.amount as AnyRec).amountMinor = "111"
  assert.equal(outAmount.amountMinor, "999", "DT-SER-REF-02: input mutation changed output amount")
})

test("DT-SER-REF-03 two serializations do not share nested references", () => {
  const input = baseEvent()
  const a = serializeForRole(input, "OWN")
  const b = serializeForRole(input, "OWN")
  assert.notStrictEqual(a.assumptions, b.assumptions)
  assert.notStrictEqual((a.assumptions as AnyRec[])[0], (b.assumptions as AnyRec[])[0])
  assert.notStrictEqual(a.amount, b.amount)
})

for (const role of ["SPO", "COA", "SEC"] as const) {
  test(`DT-SER-REF-04 ${role} output has no amount and no assumption value`, () => {
    const out = serializeForRole(baseEvent(), role)
    assert.equal(Object.hasOwn(out, "amount"), false, `DT-SER-REF-04 ${role}: amount leaked`)
    for (const assumption of out.assumptions as AnyRec[]) {
      assert.equal(Object.hasOwn(assumption, "value"), false, `DT-SER-REF-04 ${role}: policy value leaked`)
    }
  })
}

for (const badRole of ["UNKNOWN_ROLE", "admin", "ROOT", ""]) {
  test(`DT-SER-ROLE-${badRole || "EMPTY"} stays denied with UNSUPPORTED_ROLE`, () => {
    expectExplicitCode(() => serializeForRole(baseEvent(), badRole), ["UNSUPPORTED_ROLE"], `DT-SER-ROLE-${badRole}`)
  })
}

// ===========================================================================
// C. Normalized identity
// ===========================================================================

const e1 = (overrides: AnyRec = {}): AnyRec => baseEvent({ eventId: "E1", ...overrides })
const e1Padded = (overrides: AnyRec = {}): AnyRec => baseEvent({ eventId: " E1 ", ...overrides })

test("DT-ID-01 raw E1 and ' E1 ' with the same payload yield DUPLICATE_EVENT_IDENTITY", () => {
  const issues = identityIssues([e1(), e1Padded()], "DT-ID-01")
  assert.deepEqual(issues.map((i) => i.code), ["DUPLICATE_EVENT_IDENTITY"])
})

test("DT-ID-02 normalized identity ignores key order and trimmed provenance whitespace", () => {
  const a = reversed(e1({ sourceLabel: " QA " }))
  const b = e1Padded({ sourceLabel: "QA" })
  assert.equal(eventFingerprint(a), eventFingerprint(b), "DT-ID-02: normalized fingerprints differ")
  const issues = identityIssues([a, b], "DT-ID-02")
  assert.deepEqual(issues.map((i) => i.code), ["DUPLICATE_EVENT_IDENTITY"])
})

test("DT-ID-03 trimmed eventId with changed amount yields CONFLICTING_REPLAY", () => {
  const issues = identityIssues([e1(), e1Padded({ amount: moneyDto("20000") })], "DT-ID-03")
  assert.deepEqual(issues.map((i) => i.code), ["CONFLICTING_REPLAY"])
})

test("DT-ID-04 trimmed eventId with changed effectiveDate yields CONFLICTING_REPLAY", () => {
  const issues = identityIssues([e1(), e1Padded({ effectiveDate: "2026-08-01" })], "DT-ID-04")
  assert.deepEqual(issues.map((i) => i.code), ["CONFLICTING_REPLAY"])
})

test("DT-ID-05 distinct normalized identities with identical payloads yield no issue", () => {
  assert.deepEqual(identityIssues([e1({ eventId: "E1" }), e1({ eventId: "E2" })], "DT-ID-05"), [])
})

test("DT-ID-06 installment order does not change the duplicate classification", () => {
  const a = e1()
  const b = e1Padded()
  assert.deepEqual(identityIssues([a, b], "DT-ID-06.ab").map((i) => i.code), ["DUPLICATE_EVENT_IDENTITY"])
  assert.deepEqual(identityIssues([b, a], "DT-ID-06.ba").map((i) => i.code), ["DUPLICATE_EVENT_IDENTITY"])
})

test("DT-ID-07 malformed eventId returns a controlled issue code, not an incidental throw", () => {
  const bad = e1({ eventId: { salary_enc: CANARY } })
  const issues = identityIssues([e1(), bad], "DT-ID-07")
  assert.ok(issues.length > 0, "DT-ID-07: malformed identity must be reported")
  assert.equal(issues.every((i) => typeof i.code === "string" && i.code.length > 0), true)
  assert.ok(issues.some((i) => ["INVALID_EVENT", "REQUIRED_STRING"].includes(i.code)), `DT-ID-07: codes ${JSON.stringify(issues.map((i) => i.code))}`)
})

test("DT-ID-08 nested money canary returns a controlled issue code, not an incidental throw", () => {
  const bad = e1({ amount: { ...moneyDto("100"), salary_enc: CANARY } })
  const issues = identityIssues([e1(), bad], "DT-ID-08")
  assert.ok(issues.length > 0, "DT-ID-08: malformed money must be reported")
  assert.equal(issues.every((i) => typeof i.code === "string" && i.code.length > 0), true)
  assert.ok(issues.some((i) => ["INVALID_EVENT", "INVALID_MONEY"].includes(i.code)), `DT-ID-08: codes ${JSON.stringify(issues.map((i) => i.code))}`)
})

test("DT-ID-09 null event returns INVALID_EVENT, not an incidental throw", () => {
  const issues = identityIssues([null], "DT-ID-09")
  assert.ok(issues.some((i) => i.code === "INVALID_EVENT"), `DT-ID-09: codes ${JSON.stringify(issues.map((i) => i.code))}`)
})

test("DT-ID-10 malformed assumptions return a controlled issue code, not an incidental throw", () => {
  const bad = e1({ assumptions: [{ ...baseAssumption(), salary_enc: CANARY }] })
  const issues = identityIssues([e1(), bad], "DT-ID-10")
  assert.ok(issues.length > 0, "DT-ID-10: malformed assumptions must be reported")
  assert.equal(issues.every((i) => typeof i.code === "string" && i.code.length > 0), true)
  assert.ok(issues.some((i) => ["INVALID_EVENT", "INVALID_ASSUMPTIONS"].includes(i.code)), `DT-ID-10: codes ${JSON.stringify(issues.map((i) => i.code))}`)
})
