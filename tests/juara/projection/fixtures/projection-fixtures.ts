export const POLICY_VERSION = "w08-monthly-projection-v1"
export const MODEL_VERSION = "w08-monthly-model-v1"

export function money(amountMinor: string) {
  return { amountMinor, currency: "IDR" as const, scale: 2 as const }
}

export function makeEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "E1",
    sourceKind: "INPUT_MANUAL_KLUB",
    sourceLabel: "Manual",
    sourceRef: "ref-1",
    clubId: "CLUB-1",
    seasonId: "SEASON-1",
    effectiveDate: "2026-07-15",
    cashClass: "OPERATING",
    flowKind: "CASH_OUT",
    amount: money("100000"),
    revenue: false,
    scrNumerator: false,
    scrDenominator: false,
    assumptions: [],
    ...overrides,
  }
}

export interface MakeInputOptions {
  events?: any[]
  costTreatments?: Record<string, any>
  asOfDate?: string
  startPeriod?: string
  openingCash?: any
  clubId?: string
  seasonId?: string
  resolvedContext?: any
  scrThresholdsBps?: any
  modelPolicy?: any
  overrides?: Record<string, unknown>
}

export function makeInput(options: MakeInputOptions = {}) {
  const events = options.events ?? [makeEvent()]
  const costTreatments =
    options.costTreatments ??
    Object.fromEntries(
      events.map((event) => [
        event.eventId,
        { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" },
      ])
    )
  const modelPolicy = options.modelPolicy ?? {
    modelVersion: MODEL_VERSION,
    costTreatments,
    scrThresholdsBps: options.scrThresholdsBps ?? { greenMax: 5800, yellowMax: 6500 },
  }
  const base: Record<string, unknown> = {
    policyVersion: POLICY_VERSION,
    modelVersion: MODEL_VERSION,
    clubId: "CLUB-1",
    seasonId: "SEASON-1",
    resolvedContext: { fiscalYearStartMonth: 7 },
    asOfDate: "2026-07-31",
    startPeriod: "2026-07",
    openingCash: money("500000"),
    events,
    modelPolicy,
  }
  if (options.clubId !== undefined) base.clubId = options.clubId
  if (options.seasonId !== undefined) base.seasonId = options.seasonId
  if (options.resolvedContext !== undefined) base.resolvedContext = options.resolvedContext
  if (options.asOfDate !== undefined) base.asOfDate = options.asOfDate
  if (options.startPeriod !== undefined) base.startPeriod = options.startPeriod
  if (options.openingCash !== undefined) base.openingCash = options.openingCash
  return { ...base, ...(options.overrides ?? {}) } as ProjectionInputFixture
}

export interface ProjectionInputFixture {
  policyVersion: unknown
  modelVersion: unknown
  clubId: unknown
  seasonId: unknown
  resolvedContext: any
  asOfDate: unknown
  startPeriod: unknown
  openingCash: any
  events: any[]
  modelPolicy: any
  [key: string]: unknown
}

export const TREAT_NONE = { kind: "NONE" }
export const TREAT_EXPENSE = { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }
export function treatCapitalize(
  startPeriod: string,
  durationMonths: number,
  rounding = "EXACT_MINOR_RESIDUAL_LAST"
) {
  return { kind: "CAPITALIZE", schedule: { startPeriod, durationMonths, rounding } }
}
