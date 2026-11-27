/**
 * W08 numeric core. Depends only on policy.ts + W07 helpers. PURE.
 * PROPOSED-DEFAULT semantics are marked inline.
 */
import {
  addMoney,
  moneyFromMinor,
  parseMoney,
  subtractMoney,
  type MoneyDTO,
} from "../w07/money.ts"
import { endOfMonth } from "../w07/calendar.ts"
import type { ContractEvent } from "../w07/contracts.ts"
import {
  W08_POLICY_VERSION,
  W08_MODEL_VERSION,
  W08_MAX_HORIZON_MONTHS,
  type CostTreatment,
  type MonthlyProjectionDTO,
  type MonthlyProjectionInput,
  type MonthlyProjectionPeriodDTO,
  type ProjectionCompleteness,
  type ProjectionContributionDTO,
  type ProjectionIssue,
  type ProjectionResult,
  type ProjectionTotalsDTO,
  type ScrResult,
  type ValidatedProjectionInput,
  validateProjectionInput,
  periodsBetween,
  periodStartDate,
  periodEndDateExclusive,
  nextPeriod,
  amortize,
} from "./policy.ts"

const ZERO: MoneyDTO = { amountMinor: "0", currency: "IDR", scale: 2 }

function minor(v: MoneyDTO): bigint {
  return BigInt(v.amountMinor)
}
function m(v: bigint): MoneyDTO {
  return moneyFromMinor(v.toString())
}

function emptyPeriod(period: string): MonthlyProjectionPeriodDTO {
  return {
    period,
    startDate: periodStartDate(period),
    endDateExclusive: periodEndDateExclusive(period),
    openingCash: { ...ZERO },
    operatingInflow: { ...ZERO },
    investingInflow: { ...ZERO },
    financingInflow: { ...ZERO },
    totalInflow: { ...ZERO },
    operatingOutflow: { ...ZERO },
    investingOutflow: { ...ZERO },
    financingOutflow: { ...ZERO },
    totalOutflow: { ...ZERO },
    closingCash: { ...ZERO },
    recognizedRevenue: { ...ZERO },
    recognizedExpense: { ...ZERO },
    scrNumerator: { ...ZERO },
    scrDenominator: { ...ZERO },
    contributions: [],
  }
}

export function projectMonthly(rawInput: unknown): ProjectionResult {
  const validated = validateProjectionInput(rawInput)
  if (!validated.ok) return { ok: false, issues: validated.issues as ProjectionIssue[] }
  const input = validated.input as ValidatedProjectionInput

  const periods = periodsBetween(input.startPeriod, input.asOfDate)
  if (periods.length < 1 || periods.length > W08_MAX_HORIZON_MONTHS) {
    return { ok: false, issues: [{ code: "INVALID_HORIZON", path: "horizon", message: "Horizon tidak valid." }] }
  }

  // cash class of each event drives outflow class
  const eventById = new Map(input.events.map((e) => [e.eventId, e]))
  const treatmentOf = (id: string): CostTreatment => input.modelPolicy.costTreatments[id]

  // Build amortization schedule per CAPITALIZE event: map period -> minor amount
  const amortByEvent = new Map<string, Map<string, bigint>>()
  const unrecognized: ProjectionCompleteness["unrecognizedAmortization"] = []
  for (const e of input.events) {
    const t = treatmentOf(e.eventId)
    if (t.kind !== "CAPITALIZE") continue
    const sched = t.schedule
    // PROPOSED-DEFAULT: schedule starting before horizon is invalid (no opening NBV)
    if (sched.startPeriod < input.startPeriod) {
      return { ok: false, issues: [{ code: "NO_OPENING_NBV", path: `modelPolicy.costTreatments.${e.eventId}`, message: `Event ${e.eventId} schedule mulai sebelum horizon tanpa opening NBV.` }] }
    }
    const amounts = amortize(e.amount.amountMinor, sched.durationMonths)
    const m = new Map<string, bigint>()
    let cursor = sched.startPeriod
    for (let i = 0; i < amounts.length; i++) {
      m.set(cursor, (m.get(cursor) ?? BigInt(0)) + BigInt(amounts[i]))
      cursor = nextPeriod(cursor)
    }
    // remaining = sum of amounts whose period > as-of month
    let rem = BigInt(0)
    let c2 = sched.startPeriod
    for (let i = 0; i < amounts.length; i++) {
      if (c2 > input.asOfDate.slice(0, 7)) rem += BigInt(amounts[i])
      c2 = nextPeriod(c2)
    }
    if (rem > BigInt(0)) {
      unrecognized.push({ eventId: e.eventId, remainingMinor: rem.toString(), reason: "SCHEDULE_EXTENDS_AFTER_AS_OF" })
    }
    amortByEvent.set(e.eventId, m)
  }

  // Prepare period map
  const periodMap = new Map<string, MonthlyProjectionPeriodDTO>()
  for (const p of periods) periodMap.set(p, emptyPeriod(p))

  // Track excluded events
  const excluded: ProjectionCompleteness["excludedEvents"] = []
  const includedIds: string[] = []
  let denominatorSeen = false
  let numeratorSeen = false

  // Cash + revenue/expense recognition per event
  for (const e of input.events) {
    const effPeriod = e.effectiveDate.slice(0, 7)
    // PROPOSED-DEFAULT: exclude entire event if outside horizon
    if (effPeriod < periods[0]) { excluded.push({ eventId: e.eventId, reason: "BEFORE_HORIZON" }); continue }
    if (effPeriod > input.asOfDate.slice(0, 7)) { excluded.push({ eventId: e.eventId, reason: "AFTER_AS_OF" }); continue }
    includedIds.push(e.eventId)

    const t = treatmentOf(e.eventId)
    const amount = parseMoney(e.amount)
    const amtMinor = minor(amount)

    // revenue recognition
    if (e.revenue) {
      const per = periodMap.get(effPeriod)
      if (per) {
        per.recognizedRevenue = addMoney(per.recognizedRevenue, amount)
        per.contributions.push(makeContrib(e, t, "REVENUE", effPeriod, amount, undefined))
      }
    }
    // expense recognition
    if (t.kind === "EXPENSE") {
      const per = periodMap.get(effPeriod)
      if (per) {
        per.recognizedExpense = addMoney(per.recognizedExpense, amount)
        per.contributions.push(makeContrib(e, t, "EXPENSE", effPeriod, amount, undefined))
      }
    }
    // scr numerator/denominator (revenue-based flags, not cash)
    if (e.scrNumerator) {
      numeratorSeen = true
      // CAPITALIZE contributes amortization to numerator, handled below; EXPENSE contributes amount
      if (t.kind === "EXPENSE") {
        const per = periodMap.get(effPeriod)
        if (per) {
          per.scrNumerator = addMoney(per.scrNumerator, amount)
          per.contributions.push(makeContrib(e, t, "SCR_NUMERATOR", effPeriod, amount, undefined))
        }
      }
    }
    if (e.scrDenominator) {
      denominatorSeen = true
      const per = periodMap.get(effPeriod)
      if (per) {
        per.scrDenominator = addMoney(per.scrDenominator, amount)
        per.contributions.push(makeContrib(e, t, "SCR_DENOMINATOR", effPeriod, amount, undefined))
      }
    }

    // cash
    if (e.flowKind !== "NON_CASH") {
      const per = periodMap.get(effPeriod)
      if (!per) continue
      if (e.flowKind === "CASH_OUT") {
        // outflow class
        if (e.cashClass === "OPERATING") per.operatingOutflow = addMoney(per.operatingOutflow, amount)
        else if (e.cashClass === "INVESTING") per.investingOutflow = addMoney(per.investingOutflow, amount)
        else per.financingOutflow = addMoney(per.financingOutflow, amount)
        per.totalOutflow = addMoney(per.totalOutflow, amount)
        per.contributions.push(makeContrib(e, t, "CASH_OUT", effPeriod, amount, undefined))
      } else {
        // CASH_IN
        if (e.cashClass === "OPERATING") per.operatingInflow = addMoney(per.operatingInflow, amount)
        else if (e.cashClass === "INVESTING") per.investingInflow = addMoney(per.investingInflow, amount)
        else per.financingInflow = addMoney(per.financingInflow, amount)
        per.totalInflow = addMoney(per.totalInflow, amount)
        per.contributions.push(makeContrib(e, t, "CASH_IN", effPeriod, amount, undefined))
      }
    }
  }

  // Amortization contributions + SCR numerator for CAPITALIZE
  for (const e of input.events) {
    const t = treatmentOf(e.eventId)
    if (t.kind !== "CAPITALIZE") continue
    const effPeriod = e.effectiveDate.slice(0, 7)
    if (effPeriod < periods[0] || effPeriod > input.asOfDate.slice(0, 7)) continue // excluded
    const sched = t.schedule
    const schedMap = amortByEvent.get(e.eventId)!
    for (const [per, amtMinor] of schedMap.entries()) {
      const perDto = periodMap.get(per)
      if (!perDto) continue
      const amt = moneyFromMinor(amtMinor.toString())
      perDto.recognizedExpense = addMoney(perDto.recognizedExpense, amt)
      perDto.contributions.push(makeContrib(e, t, "AMORTIZATION", per, amt, e.eventId))
      if (e.scrNumerator) {
        perDto.scrNumerator = addMoney(perDto.scrNumerator, amt)
        perDto.contributions.push(makeContrib(e, t, "SCR_NUMERATOR", per, amt, e.eventId))
      }
    }
  }

  // Opening cash per period + closing
  let running = parseMoney(input.openingCash)
  for (const p of periods) {
    const per = periodMap.get(p)!
    per.openingCash = { ...running }
    per.totalInflow = addMoney(addMoney(per.operatingInflow, per.investingInflow), per.financingInflow)
    per.totalOutflow = addMoney(addMoney(per.operatingOutflow, per.investingOutflow), per.financingOutflow)
    per.closingCash = subtractMoney(addMoney(per.openingCash, per.totalInflow), per.totalOutflow)
    running = per.closingCash
  }

  // Sort contributions by contributionId
  for (const p of periods) {
    const per = periodMap.get(p)!
    per.contributions.sort((a, b) => a.contributionId.localeCompare(b.contributionId))
  }

  // Totals
  const totals: ProjectionTotalsDTO = {
    operatingInflow: { ...ZERO }, investingInflow: { ...ZERO }, financingInflow: { ...ZERO },
    totalInflow: { ...ZERO }, operatingOutflow: { ...ZERO }, investingOutflow: { ...ZERO },
    financingOutflow: { ...ZERO }, totalOutflow: { ...ZERO }, closingCash: { ...ZERO },
    recognizedRevenue: { ...ZERO }, recognizedExpense: { ...ZERO },
    scrNumerator: { ...ZERO }, scrDenominator: { ...ZERO },
  }
  for (const p of periods) {
    const per = periodMap.get(p)!
    totals.operatingInflow = addMoney(totals.operatingInflow, per.operatingInflow)
    totals.investingInflow = addMoney(totals.investingInflow, per.investingInflow)
    totals.financingInflow = addMoney(totals.financingInflow, per.financingInflow)
    totals.totalInflow = addMoney(totals.totalInflow, per.totalInflow)
    totals.operatingOutflow = addMoney(totals.operatingOutflow, per.operatingOutflow)
    totals.investingOutflow = addMoney(totals.investingOutflow, per.investingOutflow)
    totals.financingOutflow = addMoney(totals.financingOutflow, per.financingOutflow)
    totals.totalOutflow = addMoney(totals.totalOutflow, per.totalOutflow)
    totals.recognizedRevenue = addMoney(totals.recognizedRevenue, per.recognizedRevenue)
    totals.recognizedExpense = addMoney(totals.recognizedExpense, per.recognizedExpense)
    totals.scrNumerator = addMoney(totals.scrNumerator, per.scrNumerator)
    totals.scrDenominator = addMoney(totals.scrDenominator, per.scrDenominator)
  }
  totals.closingCash = running

  // SCR
  const scr = computeScr(totals.scrNumerator, totals.scrDenominator, input.modelPolicy.scrThresholdsBps, denominatorSeen)

  // Completeness
  const completeness: ProjectionCompleteness = {
    status: excluded.length > 0 || unrecognized.length > 0 ? "PARTIAL" : "COMPLETE",
    includedEventIds: includedIds,
    excludedEvents: excluded,
    unrecognizedAmortization: unrecognized,
    unavailableFields: [],
  }

  const output: MonthlyProjectionDTO = {
    policyVersion: W08_POLICY_VERSION,
    modelVersion: W08_MODEL_VERSION,
    clubId: input.clubId,
    seasonId: input.seasonId,
    resolvedContext: input.resolvedContext,
    asOfDate: input.asOfDate,
    horizon: { startPeriod: periods[0], endPeriodInclusive: periods[periods.length - 1] },
    openingCash: parseMoney(input.openingCash),
    periods: periods.map((p) => periodMap.get(p)!),
    totals,
    scr,
    completeness,
  }

  return { ok: true, output }
}

function makeContrib(
  e: ContractEvent,
  t: CostTreatment,
  component: ProjectionContributionDTO["component"],
  period: string,
  amount: MoneyDTO,
  derivedFrom?: string,
): ProjectionContributionDTO {
  const derived = derivedFrom !== undefined
  return {
    contributionId: `${e.eventId}#${component}#${period}`,
    eventId: e.eventId,
    ...(derived ? { derivedFromEventId: derivedFrom } : {}),
    sourceKind: derived ? "DERIVED_ONLY" : e.sourceKind,
    sourceLabel: e.sourceLabel,
    sourceRef: e.sourceRef,
    classification: t.kind,
    component,
    period,
    amount,
    units: "IDR_MINOR",
    policyVersion: W08_POLICY_VERSION,
    modelVersion: W08_MODEL_VERSION,
  }
}

// SCR rational comparison
function computeScr(
  numerator: MoneyDTO,
  denominator: MoneyDTO,
  thresholds: { greenMax: number; yellowMax: number },
  denominatorSeen: boolean,
): ScrResult {
  const n = minor(numerator)
  const d = minor(denominator)
  if (!denominatorSeen) {
    return { status: "UNAVAILABLE", reason: "DENOMINATOR_MISSING", numerator, denominator, unavailableFields: ["scrDenominator"] }
  }
  if (d === BigInt(0)) {
    return { status: "UNAVAILABLE", reason: "DENOMINATOR_ZERO", numerator, denominator, unavailableFields: ["scrDenominator"] }
  }
  if (d < BigInt(0)) {
    return { status: "UNAVAILABLE", reason: "DENOMINATOR_NEGATIVE", numerator, denominator, unavailableFields: ["scrDenominator"] }
  }
  // zone comparison via exact cross-multiplication (d>0)
  const lhs = n * BigInt(10000)
  const greenCmp = lhs <= BigInt(thresholds.greenMax) * d
  const yellowCmp = lhs <= BigInt(thresholds.yellowMax) * d
  const zone: "GREEN" | "YELLOW" | "RED" = greenCmp ? "GREEN" : (yellowCmp ? "YELLOW" : "RED")
  // roundedRatioBps half-away-from-zero
  const scaled = n * BigInt(10000)
  const q = scaled / d
  const rem = scaled % d
  // remainder sign follows dividend in JS bigint division; handle away-from-zero
  const absRem = rem < BigInt(0) ? -rem : rem
  const absD = d < BigInt(0) ? -d : d
  const roundUp = BigInt(2) * absRem >= absD
  const rounded = roundUp ? (scaled >= BigInt(0) ? q + BigInt(1) : q - BigInt(1)) : q
  return {
    status: "AVAILABLE",
    numerator,
    denominator,
    roundedRatioBps: rounded.toString(),
    zone,
    thresholdsBps: { greenMax: thresholds.greenMax, yellowMax: thresholds.yellowMax },
  }
}