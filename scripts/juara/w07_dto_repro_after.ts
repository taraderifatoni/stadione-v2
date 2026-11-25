import assert from "node:assert/strict"
import { parseMoney } from "../../src/lib/juara/w07/money.ts"
import {
  eventFingerprint,
  serializeForRole,
  validateContractEvent,
  validateInstallmentIdentity,
} from "../../src/lib/juara/w07/contracts.ts"

const money = (amountMinor: string) => ({ amountMinor, currency: "IDR", scale: 2 })
const baseEvent = (overrides: Record<string, unknown> = {}) => ({
  eventId: "E1",
  sourceKind: "TEMPLATE_PRD",
  sourceLabel: "QA",
  sourceRef: "QA1",
  clubId: "C1",
  seasonId: "S1",
  effectiveDate: "2026-07-01",
  cashClass: "OPERATING",
  flowKind: "CASH_IN",
  amount: money("100"),
  revenue: false,
  scrNumerator: false,
  scrDenominator: false,
  assumptions: [{ id: "A", version: "v1", sourceLabel: "QA", decisionRef: "D1", value: 1 }],
  ...overrides,
})

function thrownCode(fn: () => unknown): string | undefined {
  try {
    fn()
    return undefined
  } catch (error) {
    return error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : undefined
  }
}

const pollutedMoney = { ...money("100"), salary_enc: "CANARY" }
const pollutedEvent = baseEvent({ amount: pollutedMoney })
const pollutedValidation = validateContractEvent(pollutedEvent)
assert.equal(pollutedValidation.ok, false)
assert.ok(!pollutedValidation.ok && pollutedValidation.issues.some((issue) => issue.code === "INVALID_MONEY"))
assert.equal(thrownCode(() => parseMoney(pollutedMoney)), "UNKNOWN_MONEY_FIELD")
assert.equal(thrownCode(() => serializeForRole(pollutedEvent, "OWN")), "INVALID_MONEY")
assert.throws(() => eventFingerprint(pollutedEvent), /INVALID_MONEY/)

const aliasInput = money("100")
const parsed = parseMoney(aliasInput)
aliasInput.amountMinor = "999"
assert.deepEqual(parsed, money("100"))
assert.notStrictEqual(parsed, aliasInput)

assert.equal(
  thrownCode(() => serializeForRole(baseEvent({ sourceRef: { salary_enc: "CANARY" } }), "SPO")),
  "REQUIRED_STRING",
)

const duplicate = validateInstallmentIdentity([baseEvent(), baseEvent({ eventId: " E1 " })])
assert.deepEqual(duplicate.map((issue) => issue.code), ["DUPLICATE_EVENT_IDENTITY"])
const conflict = validateInstallmentIdentity([baseEvent(), baseEvent({ eventId: " E1 ", amount: money("200") })])
assert.deepEqual(conflict.map((issue) => issue.code), ["CONFLICTING_REPLAY"])
const malformed = validateInstallmentIdentity([null])
assert.deepEqual(malformed.map((issue) => issue.code), ["INVALID_EVENT"])

const raw = baseEvent()
const validated = validateContractEvent(raw)
assert.equal(validated.ok, true)
if (!validated.ok) throw new Error("base event must validate")
const before = serializeForRole(validated.event, "OWN")
;(raw.amount as Record<string, unknown>).amountMinor = "999"
;(raw.amount as Record<string, unknown>).currency = "USD"
;(raw.amount as Record<string, unknown>).salary_enc = "CANARY"
assert.deepEqual(serializeForRole(validated.event, "OWN"), before)
assert.equal(thrownCode(() => serializeForRole(raw, "OWN")), "INVALID_MONEY")

console.log(JSON.stringify({
  schema: "w07-dto-repro-after-v1",
  moneyUnknownAccepted: false,
  moneyExtraCode: "UNKNOWN_MONEY_FIELD",
  authorizedMoneyLeak: false,
  parseMoneyAliasesInput: false,
  extraMoneyChangesFingerprint: false,
  objectSourceRefAcceptedBySPO: false,
  objectSourceRefCode: "REQUIRED_STRING",
  normalizedDuplicateCode: "DUPLICATE_EVENT_IDENTITY",
  normalizedConflictCode: "CONFLICTING_REPLAY",
  malformedIdentityCode: "INVALID_EVENT",
  normalizedOutputStableAfterCallerMutation: true,
  mutatedRawInputCode: "INVALID_MONEY",
}, null, 2))
