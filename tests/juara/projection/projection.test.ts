import test from "node:test"
import assert from "node:assert/strict"
import { projectMonthlyCore } from "../../../src/lib/juara/projection/project.ts"
import {
  MODEL_VERSION,
  POLICY_VERSION,
  TREAT_EXPENSE,
  TREAT_NONE,
  makeEvent,
  makeInput,
  money,
  treatCapitalize,
} from "./fixtures/projection-fixtures.ts"

function coreOk(input: unknown) {
  const res = projectMonthlyCore(input)
  if (!res.ok) throw new Error(`expected ok, got ${JSON.stringify(res.issues)}`)
  return res.output
}

test("project: full single month — classes, revenue/expense separation, cash conservation, SCR, provenance", () => {
  const events = [
    makeEvent({
      eventId: "E_OP_IN",
      sourceLabel: "Sponsor",
      sourceRef: "SP-1",
      cashClass: "OPERATING",
      flowKind: "CASH_IN",
      amount: money("200000"),
      revenue: true,
      scrDenominator: true,
      effectiveDate: "2026-07-05",
    }),
    makeEvent({
      eventId: "E_INV_IN",
      cashClass: "INVESTING",
      flowKind: "CASH_IN",
      amount: money("30000"),
      effectiveDate: "2026-07-06",
    }),
    makeEvent({
      eventId: "E_FIN_IN",
      cashClass: "FINANCING",
      flowKind: "CASH_IN",
      amount: money("700000"),
      effectiveDate: "2026-07-07",
    }),
    makeEvent({
      eventId: "E_OP_OUT",
      sourceLabel: "Ops",
      sourceRef: "OPS-1",
      cashClass: "OPERATING",
      flowKind: "CASH_OUT",
      amount: money("50000"),
      scrNumerator: true,
      effectiveDate: "2026-07-08",
    }),
    makeEvent({
      eventId: "E_INV_OUT",
      cashClass: "INVESTING",
      flowKind: "CASH_OUT",
      amount: money("40000"),
      effectiveDate: "2026-07-09",
    }),
    makeEvent({
      eventId: "E_FIN_OUT",
      cashClass: "FINANCING",
      flowKind: "CASH_OUT",
      amount: money("20000"),
      effectiveDate: "2026-07-10",
    }),
    makeEvent({
      eventId: "E_NC",
      cashClass: "OPERATING",
      flowKind: "NON_CASH",
      amount: money("12000"),
      revenue: true,
      effectiveDate: "2026-07-11",
    }),
  ]
  const treatments = {
    E_OP_IN: TREAT_NONE,
    E_INV_IN: TREAT_NONE,
    E_FIN_IN: TREAT_NONE,
    E_OP_OUT: TREAT_EXPENSE,
    E_INV_OUT: TREAT_NONE,
    E_FIN_OUT: TREAT_NONE,
    E_NC: TREAT_EXPENSE,
  }
  const out = coreOk(makeInput({ events, costTreatments: treatments, openingCash: money("500000") }))

  assert.equal(out.policyVersion, POLICY_VERSION)
  assert.equal(out.modelVersion, MODEL_VERSION)
  assert.equal(out.clubId, "CLUB-1")
  assert.equal(out.seasonId, "SEASON-1")
  assert.equal(out.asOfDate, "2026-07-31")
  assert.deepEqual(out.horizon, { startPeriod: "2026-07", endPeriodInclusive: "2026-07" })
  assert.equal(out.openingCash.amountMinor, "500000")
  assert.equal(out.periods.length, 1)

  const p = out.periods[0]
  assert.equal(p.period, "2026-07")
  assert.equal(p.startDate, "2026-07-01")
  assert.equal(p.endDateExclusive, "2026-08-01")
  assert.equal(p.openingCash.amountMinor, "500000")
  assert.equal(p.operatingInflow.amountMinor, "200000")
  assert.equal(p.investingInflow.amountMinor, "30000")
  assert.equal(p.financingInflow.amountMinor, "700000")
  assert.equal(p.totalInflow.amountMinor, "930000")
  assert.equal(p.operatingOutflow.amountMinor, "50000")
  assert.equal(p.investingOutflow.amountMinor, "40000")
  assert.equal(p.financingOutflow.amountMinor, "20000")
  assert.equal(p.totalOutflow.amountMinor, "110000")
  // 500000 + 930000 - 110000 = 1320000
  assert.equal(p.closingCash.amountMinor, "1320000")
  assert.equal(p.recognizedRevenue.amountMinor, "212000")
  // 50000 expense + 12000 non-cash expense
  assert.equal(p.recognizedExpense.amountMinor, "62000")
  assert.equal(p.scrNumerator.amountMinor, "50000")
  assert.equal(p.scrDenominator.amountMinor, "200000")

  assert.deepEqual(p.contributions.map((c) => c.contributionId), [
    "E_FIN_IN#CASH_IN#2026-07",
    "E_FIN_OUT#CASH_OUT#2026-07",
    "E_INV_IN#CASH_IN#2026-07",
    "E_INV_OUT#CASH_OUT#2026-07",
    "E_NC#EXPENSE#2026-07",
    "E_NC#REVENUE#2026-07",
    "E_OP_IN#CASH_IN#2026-07",
    "E_OP_IN#REVENUE#2026-07",
    "E_OP_IN#SCR_DENOMINATOR#2026-07",
    "E_OP_OUT#CASH_OUT#2026-07",
    "E_OP_OUT#EXPENSE#2026-07",
    "E_OP_OUT#SCR_NUMERATOR#2026-07",
  ])

  const sponsorRow = p.contributions.find((c) => c.contributionId === "E_OP_IN#CASH_IN#2026-07")
  assert.ok(sponsorRow)
  assert.equal(sponsorRow?.sourceKind, "INPUT_MANUAL_KLUB")
  assert.equal(sponsorRow?.sourceLabel, "Sponsor")
  assert.equal(sponsorRow?.sourceRef, "SP-1")
  assert.equal(sponsorRow?.classification, "NONE")
  assert.equal(sponsorRow?.component, "CASH_IN")
  assert.equal(sponsorRow?.amount.amountMinor, "200000")
  assert.equal(sponsorRow?.units, "IDR_MINOR")
  assert.equal(sponsorRow?.policyVersion, POLICY_VERSION)
  assert.equal(sponsorRow?.modelVersion, MODEL_VERSION)
  assert.equal("derivedFromEventId" in (sponsorRow as object), false)

  const opsExpense = p.contributions.find((c) => c.contributionId === "E_OP_OUT#EXPENSE#2026-07")
  assert.equal(opsExpense?.classification, "EXPENSE")
  assert.equal(opsExpense?.sourceLabel, "Ops")
  assert.equal(opsExpense?.sourceRef, "OPS-1")

  // totals mirror the single period
  assert.deepEqual(out.totals, {
    operatingInflow: money("200000"),
    investingInflow: money("30000"),
    financingInflow: money("700000"),
    totalInflow: money("930000"),
    operatingOutflow: money("50000"),
    investingOutflow: money("40000"),
    financingOutflow: money("20000"),
    totalOutflow: money("110000"),
    closingCash: money("1320000"),
    recognizedRevenue: money("212000"),
    recognizedExpense: money("62000"),
    scrNumerator: money("50000"),
    scrDenominator: money("200000"),
  })

  assert.equal(out.scr.status, "AVAILABLE")
  if (out.scr.status === "AVAILABLE") {
    assert.equal(out.scr.numerator.amountMinor, "50000")
    assert.equal(out.scr.denominator.amountMinor, "200000")
    // 50000/200000 = 0.25 = 2500 bps
    assert.equal(out.scr.roundedRatioBps, "2500")
    assert.equal(out.scr.zone, "GREEN")
    assert.deepEqual(out.scr.thresholdsBps, { greenMax: 5800, yellowMax: 6500 })
  }

  assert.deepEqual(out.completeness, {
    status: "COMPLETE",
    includedEventIds: ["E_OP_IN", "E_INV_IN", "E_FIN_IN", "E_OP_OUT", "E_INV_OUT", "E_FIN_OUT", "E_NC"],
    excludedEvents: [],
    unrecognizedAmortization: [],
    unavailableFields: [],
  })
})

test("project: multi-month cash carry with negative closing cash conserved exactly", () => {
  const events = [
    makeEvent({
      eventId: "E1",
      effectiveDate: "2026-11-10",
      amount: money("250000"),
      flowKind: "CASH_OUT",
    }),
    makeEvent({
      eventId: "E2",
      effectiveDate: "2026-12-05",
      amount: money("50000"),
      flowKind: "CASH_IN",
    }),
    makeEvent({
      eventId: "E3",
      effectiveDate: "2027-01-20",
      cashClass: "FINANCING",
      flowKind: "CASH_IN",
      amount: money("400000"),
    }),
  ]
  const treatments = { E1: TREAT_EXPENSE, E2: TREAT_NONE, E3: TREAT_NONE }
  const out = coreOk(
    makeInput({
      events,
      costTreatments: treatments,
      startPeriod: "2026-11",
      asOfDate: "2027-01-31",
      openingCash: money("100000"),
    })
  )

  assert.equal(out.periods.length, 3)
  const [nov, dec, jan] = out.periods
  assert.equal(nov.period, "2026-11")
  assert.equal(nov.startDate, "2026-11-01")
  assert.equal(nov.endDateExclusive, "2026-12-01")
  assert.equal(nov.openingCash.amountMinor, "100000")
  assert.equal(nov.operatingOutflow.amountMinor, "250000")
  assert.equal(nov.totalOutflow.amountMinor, "250000")
  // 100000 - 250000 = -150000 (negative closing is kept, no remedial funding)
  assert.equal(nov.closingCash.amountMinor, "-150000")
  assert.equal(nov.recognizedExpense.amountMinor, "250000")

  assert.equal(dec.period, "2026-12")
  assert.equal(dec.startDate, "2026-12-01")
  assert.equal(dec.endDateExclusive, "2027-01-01")
  assert.equal(dec.openingCash.amountMinor, "-150000")
  assert.equal(dec.operatingInflow.amountMinor, "50000")
  assert.equal(dec.closingCash.amountMinor, "-100000")

  assert.equal(jan.period, "2027-01")
  assert.equal(jan.startDate, "2027-01-01")
  assert.equal(jan.endDateExclusive, "2027-02-01")
  assert.equal(jan.openingCash.amountMinor, "-100000")
  assert.equal(jan.financingInflow.amountMinor, "400000")
  assert.equal(jan.closingCash.amountMinor, "300000")

  assert.equal(out.totals.operatingInflow.amountMinor, "50000")
  assert.equal(out.totals.financingInflow.amountMinor, "400000")
  assert.equal(out.totals.totalInflow.amountMinor, "450000")
  assert.equal(out.totals.operatingOutflow.amountMinor, "250000")
  assert.equal(out.totals.totalOutflow.amountMinor, "250000")
  assert.equal(out.totals.closingCash.amountMinor, "300000")
  assert.equal(out.totals.recognizedExpense.amountMinor, "250000")

  assert.equal(out.scr.status, "UNAVAILABLE")
  if (out.scr.status === "UNAVAILABLE") {
    assert.equal(out.scr.reason, "DENOMINATOR_MISSING")
    assert.equal(out.scr.denominator, undefined)
  }
  assert.equal(out.completeness.status, "COMPLETE")
  assert.deepEqual(out.completeness.unavailableFields, [
    { field: "scrDenominator", reason: "DENOMINATOR_MISSING" },
  ])
})

test("project: CAPITALIZE cash in effective month, exact residual amortization, SCR numerator from amortization only", () => {
  const events = [
    makeEvent({
      eventId: "REV1",
      sourceLabel: "Matchday",
      sourceRef: "MD-1",
      effectiveDate: "2026-07-10",
      cashClass: "OPERATING",
      flowKind: "CASH_IN",
      amount: money("500000"),
      revenue: true,
      scrDenominator: true,
    }),
    makeEvent({
      eventId: "CAP1",
      sourceKind: "INPUT_MANUAL_KLUB",
      sourceLabel: "Capex",
      sourceRef: "INV-1",
      effectiveDate: "2026-07-15",
      cashClass: "INVESTING",
      flowKind: "CASH_OUT",
      amount: money("100000"),
      scrNumerator: true,
    }),
  ]
  const treatments = { REV1: TREAT_NONE, CAP1: treatCapitalize("2026-07", 3) }
  const out = coreOk(
    makeInput({
      events,
      costTreatments: treatments,
      startPeriod: "2026-07",
      asOfDate: "2026-09-30",
      openingCash: money("0"),
    })
  )

  assert.equal(out.periods.length, 3)
  const [jul, aug, sep] = out.periods

  // July: capex cash leaves, only one month amortization recognized (100000/3 = 33333)
  assert.equal(jul.openingCash.amountMinor, "0")
  assert.equal(jul.operatingInflow.amountMinor, "500000")
  assert.equal(jul.investingOutflow.amountMinor, "100000")
  assert.equal(jul.totalInflow.amountMinor, "500000")
  assert.equal(jul.totalOutflow.amountMinor, "100000")
  assert.equal(jul.closingCash.amountMinor, "400000")
  assert.equal(jul.recognizedRevenue.amountMinor, "500000")
  assert.equal(jul.recognizedExpense.amountMinor, "33333")
  assert.notEqual(jul.recognizedExpense.amountMinor, "100000")
  assert.equal(jul.scrNumerator.amountMinor, "33333")
  assert.equal(jul.scrDenominator.amountMinor, "500000")

  assert.equal(aug.openingCash.amountMinor, "400000")
  assert.equal(aug.totalInflow.amountMinor, "0")
  assert.equal(aug.totalOutflow.amountMinor, "0")
  assert.equal(aug.closingCash.amountMinor, "400000")
  assert.equal(aug.recognizedExpense.amountMinor, "33333")
  assert.equal(aug.scrNumerator.amountMinor, "33333")

  assert.equal(sep.openingCash.amountMinor, "400000")
  assert.equal(sep.closingCash.amountMinor, "400000")
  // final residual: 100000 - 33333 - 33333 = 33334
  assert.equal(sep.recognizedExpense.amountMinor, "33334")
  assert.equal(sep.scrNumerator.amountMinor, "33334")

  assert.equal(out.totals.recognizedExpense.amountMinor, "100000")
  assert.equal(out.totals.scrNumerator.amountMinor, "100000")
  assert.equal(out.totals.scrDenominator.amountMinor, "500000")
  assert.equal(out.totals.closingCash.amountMinor, "400000")

  assert.equal(out.scr.status, "AVAILABLE")
  if (out.scr.status === "AVAILABLE") {
    // 100000/500000 = 2000 bps
    assert.equal(out.scr.roundedRatioBps, "2000")
    assert.equal(out.scr.zone, "GREEN")
  }

  assert.deepEqual(jul.contributions.map((c) => c.contributionId), [
    "CAP1#AMORTIZATION#2026-07",
    "CAP1#CASH_OUT#2026-07",
    "CAP1#SCR_NUMERATOR#2026-07",
    "REV1#CASH_IN#2026-07",
    "REV1#REVENUE#2026-07",
    "REV1#SCR_DENOMINATOR#2026-07",
  ])

  const cashRow = jul.contributions.find((c) => c.contributionId === "CAP1#CASH_OUT#2026-07")
  assert.equal(cashRow?.classification, "CAPITALIZE")
  assert.equal(cashRow?.sourceKind, "INPUT_MANUAL_KLUB")
  assert.equal("derivedFromEventId" in (cashRow as object), false)

  const amortRow = jul.contributions.find((c) => c.contributionId === "CAP1#AMORTIZATION#2026-07")
  assert.ok(amortRow)
  assert.equal(amortRow?.derivedFromEventId, "CAP1")
  assert.equal(amortRow?.sourceKind, "DERIVED_ONLY")
  assert.equal(amortRow?.sourceLabel, "Capex")
  assert.equal(amortRow?.sourceRef, "INV-1")
  assert.equal(amortRow?.classification, "CAPITALIZE")
  assert.equal(amortRow?.amount.amountMinor, "33333")

  const scrAmortRow = jul.contributions.find((c) => c.contributionId === "CAP1#SCR_NUMERATOR#2026-07")
  assert.equal(scrAmortRow?.derivedFromEventId, "CAP1")
  assert.equal(scrAmortRow?.sourceKind, "DERIVED_ONLY")
  assert.equal(scrAmortRow?.amount.amountMinor, "33333")

  assert.equal(out.completeness.status, "COMPLETE")
  assert.deepEqual(out.completeness.unrecognizedAmortization, [])
})

test("project: CAPITALIZE schedule beyond as-of reports unrecognized remainder and PARTIAL completeness", () => {
  const out = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "CAP2",
          cashClass: "INVESTING",
          flowKind: "CASH_OUT",
          amount: money("100000"),
          scrNumerator: true,
        }),
      ],
      costTreatments: { CAP2: treatCapitalize("2026-07", 4) },
      startPeriod: "2026-07",
      asOfDate: "2026-08-31",
      openingCash: money("0"),
    })
  )

  assert.equal(out.periods.length, 2)
  // 100000/4 = 25000 recognized in Jul and Aug; Sep+Oct 50000 unrecognized
  assert.equal(out.periods[0].recognizedExpense.amountMinor, "25000")
  assert.equal(out.periods[1].recognizedExpense.amountMinor, "25000")
  assert.equal(out.totals.recognizedExpense.amountMinor, "50000")
  assert.equal(out.totals.scrNumerator.amountMinor, "50000")
  assert.equal(out.periods[0].closingCash.amountMinor, "-100000")
  assert.equal(out.periods[1].closingCash.amountMinor, "-100000")

  assert.equal(out.completeness.status, "PARTIAL")
  assert.deepEqual(out.completeness.includedEventIds, ["CAP2"])
  assert.deepEqual(out.completeness.excludedEvents, [])
  assert.deepEqual(out.completeness.unrecognizedAmortization, [
    { eventId: "CAP2", remainingMinor: "50000", reason: "SCHEDULE_EXTENDS_AFTER_AS_OF" },
  ])
})

test("project: CAPITALIZE schedule starting after as-of produces no amortization and full unrecognized remainder", () => {
  const out = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "CAP3",
          cashClass: "INVESTING",
          flowKind: "CASH_OUT",
          amount: money("60000"),
          effectiveDate: "2026-07-05",
        }),
      ],
      costTreatments: { CAP3: treatCapitalize("2026-09", 2) },
      startPeriod: "2026-07",
      asOfDate: "2026-08-31",
      openingCash: money("0"),
    })
  )

  // Cash happens in July, but schedule starts after as-of (Sep/Oct): 30000 + 30000 unrecognized.
  assert.equal(out.periods[0].investingOutflow.amountMinor, "60000")
  assert.equal(out.periods[0].recognizedExpense.amountMinor, "0")
  assert.equal(out.periods[1].recognizedExpense.amountMinor, "0")
  assert.equal(out.totals.recognizedExpense.amountMinor, "0")
  assert.equal(out.completeness.status, "PARTIAL")
  assert.deepEqual(out.completeness.unrecognizedAmortization, [
    { eventId: "CAP3", remainingMinor: "60000", reason: "SCHEDULE_EXTENDS_AFTER_AS_OF" },
  ])
})

test("project: events outside horizon are excluded explicitly (BEFORE_HORIZON / AFTER_AS_OF) with boundary inclusive", () => {
  const events = [
    makeEvent({
      eventId: "BEFORE",
      effectiveDate: "2026-07-31",
      flowKind: "CASH_IN",
      amount: money("500000"),
      revenue: true,
      scrDenominator: true,
    }),
    makeEvent({
      eventId: "AFTER",
      effectiveDate: "2026-09-01",
      flowKind: "CASH_IN",
      amount: money("200000"),
    }),
    makeEvent({
      eventId: "INSIDE",
      effectiveDate: "2026-08-31",
      cashClass: "FINANCING",
      flowKind: "CASH_IN",
      amount: money("100000"),
    }),
  ]
  const treatments = { BEFORE: TREAT_NONE, AFTER: TREAT_NONE, INSIDE: TREAT_NONE }
  const out = coreOk(
    makeInput({
      events,
      costTreatments: treatments,
      startPeriod: "2026-08",
      asOfDate: "2026-08-31",
      openingCash: money("0"),
    })
  )

  assert.equal(out.periods.length, 1)
  const aug = out.periods[0]
  assert.equal(aug.financingInflow.amountMinor, "100000")
  assert.equal(aug.totalInflow.amountMinor, "100000")
  assert.equal(aug.closingCash.amountMinor, "100000")
  assert.equal(aug.recognizedRevenue.amountMinor, "0")
  assert.equal(aug.scrDenominator.amountMinor, "0")
  assert.deepEqual(aug.contributions.map((c) => c.contributionId), ["INSIDE#CASH_IN#2026-08"])

  assert.equal(out.completeness.status, "PARTIAL")
  assert.deepEqual(out.completeness.includedEventIds, ["INSIDE"])
  assert.deepEqual(out.completeness.excludedEvents, [
    { eventId: "BEFORE", reason: "BEFORE_HORIZON" },
    { eventId: "AFTER", reason: "AFTER_AS_OF" },
  ])

  assert.equal(out.scr.status, "UNAVAILABLE")
  if (out.scr.status === "UNAVAILABLE") assert.equal(out.scr.reason, "DENOMINATOR_MISSING")
})

test("project: future CAPITALIZE event with schedule already started is excluded entirely (no amortization)", () => {
  const events = [
    makeEvent({
      eventId: "INS_CASH",
      effectiveDate: "2026-07-01",
      flowKind: "CASH_IN",
      amount: money("1000"),
    }),
    makeEvent({
      eventId: "FUT",
      effectiveDate: "2026-09-10",
      cashClass: "INVESTING",
      flowKind: "CASH_OUT",
      amount: money("90000"),
      scrNumerator: true,
    }),
  ]
  const treatments = { INS_CASH: TREAT_NONE, FUT: treatCapitalize("2026-07", 3) }
  const out = coreOk(
    makeInput({
      events,
      costTreatments: treatments,
      startPeriod: "2026-07",
      asOfDate: "2026-08-31",
      openingCash: money("0"),
    })
  )

  assert.equal(out.periods.length, 2)
  assert.equal(out.totals.recognizedExpense.amountMinor, "0")
  assert.equal(out.totals.scrNumerator.amountMinor, "0")
  assert.equal(out.totals.investingOutflow.amountMinor, "0")
  const allContribs = out.periods.flatMap((p) => p.contributions)
  assert.equal(allContribs.some((c) => c.eventId === "FUT"), false)
  assert.equal(out.completeness.status, "PARTIAL")
  assert.deepEqual(out.completeness.includedEventIds, ["INS_CASH"])
  assert.deepEqual(out.completeness.excludedEvents, [{ eventId: "FUT", reason: "AFTER_AS_OF" }])
  assert.deepEqual(out.completeness.unrecognizedAmortization, [])
})

test("project: EXPENSE recognizes full amount in effective month and never creates amortization rows", () => {
  const out = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "EXP",
          effectiveDate: "2026-07-20",
          flowKind: "CASH_OUT",
          amount: money("100000"),
          scrNumerator: true,
        }),
      ],
      costTreatments: { EXP: TREAT_EXPENSE },
      startPeriod: "2026-07",
      asOfDate: "2026-08-31",
      openingCash: money("0"),
    })
  )

  assert.equal(out.periods[0].recognizedExpense.amountMinor, "100000")
  assert.equal(out.periods[1].recognizedExpense.amountMinor, "0")
  assert.equal(out.periods[0].scrNumerator.amountMinor, "100000")
  assert.equal(out.periods[1].scrNumerator.amountMinor, "0")
  assert.deepEqual(out.periods[0].contributions.map((c) => c.contributionId), [
    "EXP#CASH_OUT#2026-07",
    "EXP#EXPENSE#2026-07",
    "EXP#SCR_NUMERATOR#2026-07",
  ])
  const all = out.periods.flatMap((p) => p.contributions)
  assert.equal(all.filter((c) => c.component === "AMORTIZATION").length, 0)
  assert.equal(out.periods[0].closingCash.amountMinor, "-100000")
  assert.equal(out.periods[1].closingCash.amountMinor, "-100000")
})

test("project: leap-day month-end as-of includes Feb 29 and excludes Mar 1", () => {
  const events = [
    makeEvent({
      eventId: "LEAP",
      effectiveDate: "2028-02-29",
      flowKind: "CASH_IN",
      amount: money("100000"),
    }),
    makeEvent({
      eventId: "MAR",
      effectiveDate: "2028-03-01",
      flowKind: "CASH_IN",
      amount: money("50000"),
    }),
  ]
  const out = coreOk(
    makeInput({
      events,
      costTreatments: { LEAP: TREAT_NONE, MAR: TREAT_NONE },
      startPeriod: "2028-02",
      asOfDate: "2028-02-29",
      openingCash: money("0"),
    })
  )
  assert.equal(out.periods.length, 1)
  assert.equal(out.periods[0].period, "2028-02")
  assert.equal(out.periods[0].startDate, "2028-02-01")
  assert.equal(out.periods[0].endDateExclusive, "2028-03-01")
  assert.equal(out.periods[0].closingCash.amountMinor, "100000")
  assert.deepEqual(out.completeness.includedEventIds, ["LEAP"])
  assert.deepEqual(out.completeness.excludedEvents, [{ eventId: "MAR", reason: "AFTER_AS_OF" }])
})

test("project: scratch card SCR states ZERO and NEGATIVE through horizon totals", () => {
  const zero = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "N",
          cashClass: "OPERATING",
          flowKind: "NON_CASH",
          amount: money("500"),
          revenue: false,
          scrNumerator: true,
        }),
        makeEvent({
          eventId: "D",
          cashClass: "OPERATING",
          flowKind: "NON_CASH",
          amount: money("0"),
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { N: TREAT_EXPENSE, D: TREAT_NONE },
      openingCash: money("0"),
    })
  )
  assert.equal(zero.scr.status, "UNAVAILABLE")
  if (zero.scr.status === "UNAVAILABLE") {
    assert.equal(zero.scr.reason, "DENOMINATOR_ZERO")
    assert.equal(zero.scr.numerator?.amountMinor, "500")
    assert.equal(zero.scr.denominator?.amountMinor, "0")
  }
  assert.equal(zero.completeness.status, "COMPLETE")
  assert.deepEqual(zero.completeness.unavailableFields, [
    { field: "scrDenominator", reason: "DENOMINATOR_ZERO" },
  ])

  const negative = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "N2",
          cashClass: "OPERATING",
          flowKind: "NON_CASH",
          amount: money("500"),
          scrNumerator: true,
        }),
        makeEvent({
          eventId: "D2",
          cashClass: "OPERATING",
          flowKind: "NON_CASH",
          amount: money("-1000"),
          revenue: true,
          scrDenominator: true,
        }),
      ],
      costTreatments: { N2: TREAT_EXPENSE, D2: TREAT_NONE },
      openingCash: money("0"),
    })
  )
  assert.equal(negative.scr.status, "UNAVAILABLE")
  if (negative.scr.status === "UNAVAILABLE") {
    assert.equal(negative.scr.reason, "DENOMINATOR_NEGATIVE")
    assert.equal(negative.scr.numerator?.amountMinor, "500")
    assert.equal(negative.scr.denominator?.amountMinor, "-1000")
  }
  assert.equal(negative.completeness.status, "COMPLETE")
})

test("project: FINANCING inflow never enters revenue or SCR denominator", () => {
  const out = coreOk(
    makeInput({
      events: [
        makeEvent({
          eventId: "EQUITY",
          cashClass: "FINANCING",
          flowKind: "CASH_IN",
          amount: money("1000000"),
        }),
      ],
      costTreatments: { EQUITY: TREAT_NONE },
      openingCash: money("0"),
    })
  )
  assert.equal(out.periods[0].financingInflow.amountMinor, "1000000")
  assert.equal(out.periods[0].recognizedRevenue.amountMinor, "0")
  assert.equal(out.periods[0].scrDenominator.amountMinor, "0")
  assert.equal(out.scr.status, "UNAVAILABLE")
  if (out.scr.status === "UNAVAILABLE") assert.equal(out.scr.reason, "DENOMINATOR_MISSING")
  assert.deepEqual(out.periods[0].contributions.map((c) => c.contributionId), [
    "EQUITY#CASH_IN#2026-07",
  ])
})
