import test from "node:test"
import assert from "node:assert/strict"
import { projectMonthly } from "../../src/lib/juara/w08/projection.ts"
import { moneyFromMinor } from "../../src/lib/juara/w07/money.ts"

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
    amount: moneyFromMinor("100000"),
    revenue: false,
    scrNumerator: false,
    scrDenominator: false,
    assumptions: [],
    ...overrides,
  }
}

function baseInput(overrides: any = {}) {
  return {
    policyVersion: "w08-monthly-projection-v1",
    modelVersion: "w08-monthly-model-v1",
    clubId: "C1",
    seasonId: "S1",
    resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31",
    startPeriod: "2026-07",
    openingCash: moneyFromMinor("500000"),
    events: [baseEvent()],
    modelPolicy: {
      modelVersion: "w08-monthly-model-v1",
      costTreatments: { E1: { kind: "NONE" } },
      scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 },
    },
    ...overrides,
  }
}

test("w08 smoke: cash conservation single month", () => {
  const r = projectMonthly(baseInput())
  assert.equal(r.ok, true)
  if (!r.ok) return
  const p = r.output.periods[0]
  const closing = BigInt(p.openingCash.amountMinor) + BigInt(p.totalInflow.amountMinor) - BigInt(p.totalOutflow.amountMinor)
  assert.equal(closing.toString(), p.closingCash.amountMinor)
  assert.equal(r.output.periods.length, 1)
})

test("w08 smoke: negative closing allowed", () => {
  const r = projectMonthly(baseInput({ openingCash: moneyFromMinor("0"), events: [baseEvent({ flowKind: "CASH_OUT", amount: moneyFromMinor("100000") })], modelPolicy: { modelVersion: "w08-monthly-model-v1", costTreatments: { E1: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }, scrThresholdsBps: { greenMax: 5800, yellowMax: 6500 } } }))
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.output.periods[0].closingCash.amountMinor, "-100000")
})

test("w08 smoke: validation rejects mixed club", () => {
  const r = projectMonthly(baseInput({ events: [baseEvent({ clubId: "C2" })] }))
  assert.equal(r.ok, false)
})