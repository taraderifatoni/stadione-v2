/**
 * W08 monthly projection — policy overlay on the accepted W07 contract.
 *
 * PURE. No network/DB/framework/provider dependency. No default values for any
 * input; unsupported policy/model versions fail explicitly.
 *
 * PROPOSED-DEFAULT markers below implement conservative v1 semantics that are
 * STILL AWAITING Owner confirmation (see docs/superpowers/specs/... and
 * docs/superpowers/plans/...). They are not hidden defaults: each is documented
 * and exercised by tests. Do not treat this module as accepted until those
 * decisions are confirmed.
 */

import {
  type CashClass,
  type ContractEvent,
  type SourceKind,
  type ValidationIssue,
  validateContractEvent,
  validateInstallmentIdentity,
} from "../w07/contracts.ts"
import type { ResolvedFiscalContext } from "../w07/calendar.ts"
import { parseMoney, type MoneyDTO } from "../w07/money.ts"
import { assertResolvedFiscalContext, endOfMonth, parseLocalDate } from "../w07/calendar.ts"

export const W08_POLICY_VERSION = "w08-monthly-projection-v1"
export const W08_MODEL_VERSION = "w08-monthly-model-v1"
export const W08_MAX_HORIZON_MONTHS = 120

// ---------- cost treatment ----------

export type CostTreatment =
  | { kind: "NONE" }
  | { kind: "EXPENSE"; recognition: "EFFECTIVE_MONTH" }
  | {
      kind: "CAPITALIZE"
      schedule: {
        startPeriod: string // YYYY-MM
        durationMonths: number // positive safe integer
        rounding: "EXACT_MINOR_RESIDUAL_LAST"
      }
    }

// ---------- input ----------

export interface ModelPolicy {
  modelVersion: typeof W08_MODEL_VERSION
  costTreatments: Record<string, CostTreatment>
  scrThresholdsBps: { greenMax: number; yellowMax: number }
}

export interface MonthlyProjectionInput {
  policyVersion: typeof W08_POLICY_VERSION
  modelVersion: typeof W08_MODEL_VERSION
  clubId: string
  seasonId: string
  resolvedContext: ResolvedFiscalContext
  asOfDate: string
  startPeriod: string // YYYY-MM
  openingCash: MoneyDTO
  events: ContractEvent[]
  modelPolicy: ModelPolicy
  role?: string
}

// ---------- output ----------

export interface ProjectionContributionDTO {
  contributionId: string // `${eventId}#${component}#${period}`
  eventId: string
  derivedFromEventId?: string
  sourceKind: SourceKind
  sourceLabel: string
  sourceRef: string
  classification: CostTreatment["kind"]
  component:
    | "CASH_IN"
    | "CASH_OUT"
    | "REVENUE"
    | "EXPENSE"
    | "AMORTIZATION"
    | "SCR_NUMERATOR"
    | "SCR_DENOMINATOR"
  period: string
  amount: MoneyDTO
  units: "IDR_MINOR"
  policyVersion: string
  modelVersion: string
}

export interface MonthlyProjectionPeriodDTO {
  period: string
  startDate: string
  endDateExclusive: string
  openingCash: MoneyDTO
  operatingInflow: MoneyDTO
  investingInflow: MoneyDTO
  financingInflow: MoneyDTO
  totalInflow: MoneyDTO
  operatingOutflow: MoneyDTO
  investingOutflow: MoneyDTO
  financingOutflow: MoneyDTO
  totalOutflow: MoneyDTO
  closingCash: MoneyDTO
  recognizedRevenue: MoneyDTO
  recognizedExpense: MoneyDTO
  scrNumerator: MoneyDTO
  scrDenominator: MoneyDTO
  contributions: ProjectionContributionDTO[]
}

export interface ProjectionTotalsDTO {
  operatingInflow: MoneyDTO
  investingInflow: MoneyDTO
  financingInflow: MoneyDTO
  totalInflow: MoneyDTO
  operatingOutflow: MoneyDTO
  investingOutflow: MoneyDTO
  financingOutflow: MoneyDTO
  totalOutflow: MoneyDTO
  closingCash: MoneyDTO
  recognizedRevenue: MoneyDTO
  recognizedExpense: MoneyDTO
  scrNumerator: MoneyDTO
  scrDenominator: MoneyDTO
}

export type ScrResult =
  | {
      status: "AVAILABLE"
      numerator: MoneyDTO
      denominator: MoneyDTO
      roundedRatioBps: string
      zone: "GREEN" | "YELLOW" | "RED"
      thresholdsBps: { greenMax: number; yellowMax: number }
    }
  | {
      status: "UNAVAILABLE"
      reason: "DENOMINATOR_MISSING" | "DENOMINATOR_ZERO" | "DENOMINATOR_NEGATIVE"
      numerator?: MoneyDTO
      denominator?: MoneyDTO
      unavailableFields: string[]
    }

export interface ProjectionCompleteness {
  status: "COMPLETE" | "PARTIAL"
  includedEventIds: string[]
  excludedEvents: Array<{ eventId: string; reason: "BEFORE_HORIZON" | "AFTER_AS_OF" }>
  unrecognizedAmortization: Array<{ eventId: string; remainingMinor: string; reason: "SCHEDULE_EXTENDS_AFTER_AS_OF" }>
  unavailableFields: Array<{ field: string; reason: string }>
}

export interface MonthlyProjectionDTO {
  policyVersion: string
  modelVersion: string
  clubId: string
  seasonId: string
  resolvedContext: ResolvedFiscalContext
  asOfDate: string
  horizon: { startPeriod: string; endPeriodInclusive: string }
  openingCash: MoneyDTO
  periods: MonthlyProjectionPeriodDTO[]
  totals: ProjectionTotalsDTO
  scr: ScrResult
  completeness: ProjectionCompleteness
}

export type W07Role = "OWN" | "CEO" | "FIN" | "SPO" | "COA" | "SEC"

export type RoleSafeProjectionDTO =
  | { role: "OWN" | "CEO" | "FIN"; projection: MonthlyProjectionDTO }
  | {
      role: "SPO" | "COA" | "SEC"
      policyVersion: string
      modelVersion: string
      clubId: string
      seasonId: string
      periodCount: number
      completenessStatus: "COMPLETE" | "PARTIAL"
      unavailableFieldNames: string[]
    }

export interface ProjectionIssue {
  code: string
  path: string
  message: string
}

export type ProjectionResult =
  | { ok: true; output: MonthlyProjectionDTO }
  | { ok: false; issues: ProjectionIssue[] }

// ---------- validation helpers ----------

const PERIOD_RE = /^\d{4}-(?:0[1-9]|1[0-2])$/
const MONEY_KEYS_CHECK = (v: unknown) => v && typeof v === "object" && !Array.isArray(v)

function issue(code: string, path: string, message: string): ProjectionIssue {
  return { code, path, message }
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0
}

function isSafePositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0
}

function validateCostTreatment(value: unknown, path: string, issues: ProjectionIssue[]): CostTreatment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    issues.push(issue("INVALID_TREATMENT", path, "CostTreatment harus objek."))
    return null
  }
  const t = value as Record<string, unknown>
  if (t.kind === "NONE") {
    if (Object.keys(t).length !== 1) issues.push(issue("INVALID_TREATMENT", path, "NONE tidak boleh membawa field lain."))
    return issues.length ? null : { kind: "NONE" }
  }
  if (t.kind === "EXPENSE") {
    if (t.recognition !== "EFFECTIVE_MONTH") issues.push(issue("INVALID_TREATMENT", path, "EXPENSE wajib recognition EFFECTIVE_MONTH."))
    if (Object.keys(t).length !== 2) issues.push(issue("INVALID_TREATMENT", path, "EXPENSE hanya recognition."))
    return issues.some((i) => i.path.startsWith(path)) ? null : { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" }
  }
  if (t.kind === "CAPITALIZE") {
    const s = t.schedule
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      issues.push(issue("INVALID_SCHEDULE", `${path}.schedule`, "Schedule wajib objek."))
      return null
    }
    const sch = s as Record<string, unknown>
    if (!isNonEmptyString(sch.startPeriod) || !PERIOD_RE.test(sch.startPeriod as string)) {
      issues.push(issue("INVALID_PERIOD", `${path}.schedule.startPeriod`, "startPeriod wajib YYYY-MM."))
    }
    if (!isSafePositiveInt(sch.durationMonths)) {
      issues.push(issue("INVALID_DURATION", `${path}.schedule.durationMonths`, "durationMonths wajib integer positif."))
    }
    if (sch.rounding !== "EXACT_MINOR_RESIDUAL_LAST") {
      issues.push(issue("INVALID_ROUNDING", `${path}.schedule.rounding`, "rounding wajib EXACT_MINOR_RESIDUAL_LAST."))
    }
    if (Object.keys(sch).length !== 3) issues.push(issue("INVALID_SCHEDULE", `${path}.schedule`, "Schedule hanya startPeriod, durationMonths, rounding."))
    if (Object.keys(t).length !== 2) issues.push(issue("INVALID_TREATMENT", path, "CAPITALIZE hanya schedule."))
    if (issues.some((i) => i.path.startsWith(path))) return null
    return {
      kind: "CAPITALIZE",
      schedule: {
        startPeriod: (sch.startPeriod as string).trim(),
        durationMonths: sch.durationMonths as number,
        rounding: "EXACT_MINOR_RESIDUAL_LAST",
      },
    }
  }
  issues.push(issue("INVALID_TREATMENT_KIND", path, "kind harus NONE/EXPENSE/CAPITALIZE."))
  return null
}

function validateModelPolicy(value: unknown, issues: ProjectionIssue[]): ModelPolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    issues.push(issue("INVALID_MODEL_POLICY", "modelPolicy", "modelPolicy wajib objek."))
    return null
  }
  const m = value as Record<string, unknown>
  const keys = Object.keys(m)
  if (keys.some((k) => !["modelVersion", "costTreatments", "scrThresholdsBps"].includes(k))) {
    issues.push(issue("UNKNOWN_FIELD", "modelPolicy", "Field modelPolicy tidak dikenal."))
  }
  if (m.modelVersion !== W08_MODEL_VERSION) {
    issues.push(issue("UNSUPPORTED_MODEL_VERSION", "modelPolicy.modelVersion", `modelVersion harus ${W08_MODEL_VERSION}.`))
  }
  if (!m.costTreatments || typeof m.costTreatments !== "object" || Array.isArray(m.costTreatments)) {
    issues.push(issue("INVALID_COST_TREATMENTS", "modelPolicy.costTreatments", "costTreatments wajib objek."))
  }
  const ct: Record<string, CostTreatment> = {}
  if (m.costTreatments && typeof m.costTreatments === "object" && !Array.isArray(m.costTreatments)) {
    for (const [k, v] of Object.entries(m.costTreatments as Record<string, unknown>)) {
      const t = validateCostTreatment(v, `modelPolicy.costTreatments.${k}`, issues)
      if (t) ct[k] = t
    }
  }
  // thresholds
  let thresholds: { greenMax: number; yellowMax: number } | null = null
  const th = m.scrThresholdsBps
  if (!th || typeof th !== "object" || Array.isArray(th)) {
    issues.push(issue("INVALID_THRESHOLDS", "modelPolicy.scrThresholdsBps", "scrThresholdsBps wajib objek."))
  } else {
    const t = th as Record<string, unknown>
    if (Object.keys(t).some((k) => !["greenMax", "yellowMax"].includes(k))) {
      issues.push(issue("UNKNOWN_FIELD", "modelPolicy.scrThresholdsBps", "Field threshold tidak dikenal."))
    }
    if (typeof t.greenMax !== "number" || !Number.isInteger(t.greenMax) || t.greenMax < 0 || t.greenMax > 10000) {
      issues.push(issue("INVALID_THRESHOLD", "modelPolicy.scrThresholdsBps.greenMax", "greenMax wajib bps 0..10000."))
    }
    if (typeof t.yellowMax !== "number" || !Number.isInteger(t.yellowMax) || t.yellowMax < 0 || t.yellowMax > 10000) {
      issues.push(issue("INVALID_THRESHOLD", "modelPolicy.scrThresholdsBps.yellowMax", "yellowMax wajib bps 0..10000."))
    }
    if (typeof t.greenMax === "number" && typeof t.yellowMax === "number" && t.greenMax > t.yellowMax) {
      issues.push(issue("INVALID_THRESHOLD_ORDER", "modelPolicy.scrThresholdsBps", "greenMax <= yellowMax."))
    }
    if (!issues.some((i) => i.path.startsWith("modelPolicy.scrThresholdsBps"))) {
      thresholds = { greenMax: t.greenMax as number, yellowMax: t.yellowMax as number }
    }
  }
  if (issues.some((i) => i.path.startsWith("modelPolicy"))) return null
  return { modelVersion: W08_MODEL_VERSION, costTreatments: ct, scrThresholdsBps: thresholds! }
}

// ---------- top-level validation ----------

export interface ValidatedProjectionInput {
  clubId: string
  seasonId: string
  resolvedContext: ResolvedFiscalContext
  asOfDate: string
  startPeriod: string
  openingCash: MoneyDTO
  events: ContractEvent[]
  modelPolicy: ModelPolicy
}

export function validateProjectionInput(value: unknown): { ok: true; input: ValidatedProjectionInput } | { ok: false; issues: ProjectionIssue[] } {
  const issues: ProjectionIssue[] = []
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: [issue("INVALID_INPUT", "$", "Input wajib objek.")] }
  }
  const v = value as Record<string, unknown>

  const INPUT_KEYS = new Set([
    "policyVersion", "modelVersion", "clubId", "seasonId", "resolvedContext", "asOfDate",
    "startPeriod", "openingCash", "events", "modelPolicy",
  ])
  if (Object.keys(v).some((k) => !INPUT_KEYS.has(k))) {
    issues.push(issue("UNKNOWN_FIELD", "$", "Field input tidak dikenal."))
  }

  if (v.policyVersion !== W08_POLICY_VERSION) {
    issues.push(issue("UNSUPPORTED_POLICY_VERSION", "policyVersion", `policyVersion harus ${W08_POLICY_VERSION}.`))
  }
  if (v.modelVersion !== W08_MODEL_VERSION) {
    issues.push(issue("UNSUPPORTED_MODEL_VERSION", "modelVersion", `modelVersion harus ${W08_MODEL_VERSION}.`))
  }
  if (!isNonEmptyString(v.clubId)) issues.push(issue("INVALID_CLUB", "clubId", "clubId wajib string non-kosong."))
  if (!isNonEmptyString(v.seasonId)) issues.push(issue("INVALID_SEASON", "seasonId", "seasonId wajib string non-kosong."))

  // resolved context
  try { assertResolvedFiscalContext(v.resolvedContext) } catch (e) {
    issues.push(issue("INVALID_FISCAL_CONTEXT", "resolvedContext", (e as Error).message))
  }

  // as-of date
  let asOf: string | null = null
  try {
    parseLocalDate(v.asOfDate as any)
    asOf = v.asOfDate as string
  } catch {
    issues.push(issue("INVALID_AS_OF", "asOfDate", "asOfDate wajib YYYY-MM-DD valid."))
  }
  // PROPOSED-DEFAULT: as-of must be last calendar day of a month.
  if (asOf) {
    const d = parseLocalDate(asOf)
    const last = (d.month === 2 ? (d.year % 4 === 0 && (d.year % 100 !== 0 || d.year % 400 === 0) ? 29 : 28)
      : [1, 3, 5, 7, 8, 10, 12].includes(d.month) ? 31 : 30)
    if (d.day !== last) {
      issues.push(issue("AS_OF_NOT_MONTH_END", "asOfDate", "PROPOSED-DEFAULT: asOfDate wajib hari terakhir bulan."))
    }
  }

  // start period
  if (!isNonEmptyString(v.startPeriod) || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(v.startPeriod as string)) {
    issues.push(issue("INVALID_START_PERIOD", "startPeriod", "startPeriod wajib YYYY-MM."))
  }

  // opening cash
  let opening: MoneyDTO | null = null
  try { opening = parseMoney(v.openingCash) } catch {
    issues.push(issue("INVALID_OPENING_CASH", "openingCash", "openingCash wajib MoneyDTO valid."))
  }

  // events
  if (!Array.isArray(v.events)) {
    issues.push(issue("INVALID_EVENTS", "events", "events wajib array."))
  }
  const events: ContractEvent[] = []
  if (Array.isArray(v.events)) {
    v.events.forEach((raw, i) => {
      const validated = validateContractEvent(raw)
      if (!validated.ok) {
        issues.push(issue("INVALID_EVENT", `events[${i}]`, validated.issues.map((x) => x.code).join(",")))
        return
      }
      events.push(validated.event)
    })
    // mixed club/season
    const clubId = v.clubId
    const seasonId = v.seasonId
    for (const e of events) {
      if (isNonEmptyString(clubId) && e.clubId !== (clubId as string).trim()) {
        issues.push(issue("MIXED_CLUB", "events", `Event ${e.eventId} klub berbeda.`))
      }
      if (isNonEmptyString(seasonId) && e.seasonId !== (seasonId as string).trim()) {
        issues.push(issue("MIXED_SEASON", "events", `Event ${e.eventId} musim berbeda.`))
      }
    }
    // identity
    const idIssues = validateInstallmentIdentity(v.events)
    for (const ii of idIssues) issues.push(issue(ii.code, ii.path, ii.message))
    // PROPOSED-DEFAULT: reject supersedes in v1
    for (const e of events) {
      if (e.supersedes !== undefined) {
        issues.push(issue("SUPERSEDES_UNSUPPORTED", `events`, `Event ${e.eventId} membawa supersedes; v1 menolak.`))
      }
    }
  }

  // model policy
  const mp = validateModelPolicy(v.modelPolicy, issues)

  // treatment coverage: exactly normalized event ids
  if (mp && Array.isArray(v.events)) {
    const ids = new Set(events.map((e) => e.eventId))
    const provided = new Set(Object.keys(mp.costTreatments))
    for (const id of ids) {
      if (!provided.has(id)) issues.push(issue("MISSING_TREATMENT", `modelPolicy.costTreatments.${id}`, `Treatment untuk ${id} hilang.`))
    }
    for (const id of provided) {
      if (!ids.has(id)) issues.push(issue("EXTRA_TREATMENT", `modelPolicy.costTreatments.${id}`, `Treatment extra ${id}.`))
    }
    // PROPOSED-DEFAULT matrix
    for (const e of events) {
      const t = mp.costTreatments[e.eventId]
      if (!t) continue
      // FINANCING must be NONE
      if (e.cashClass === "FINANCING" && t.kind !== "NONE") {
        issues.push(issue("FINANCING_TREATMENT_INVALID", `modelPolicy.costTreatments.${e.eventId}`, "FINANCING wajib NONE."))
      }
      if (e.cashClass === "FINANCING" && (e.revenue || e.scrNumerator || e.scrDenominator)) {
        issues.push(issue("FINANCING_FLAG_INVALID", `events`, `Event ${e.eventId} FINANCING tidak boleh revenue/SCR.`))
      }
      // CAPITALIZE requires INVESTING + CASH_OUT
      if (t.kind === "CAPITALIZE") {
        if (e.cashClass !== "INVESTING" || e.flowKind !== "CASH_OUT") {
          issues.push(issue("CAPITALIZE_CLASS_INVALID", `modelPolicy.costTreatments.${e.eventId}`, "CAPITALIZE wajib INVESTING + CASH_OUT."))
        }
        if (e.revenue || e.scrDenominator) {
          issues.push(issue("CAPITALIZE_FLAG_INVALID", `modelPolicy.costTreatments.${e.eventId}`, "CAPITALIZE tidak boleh revenue/denominator."))
        }
      }
      // EXPENSE requires OPERATING + CASH_OUT/NON_CASH
      if (t.kind === "EXPENSE") {
        if (e.cashClass !== "OPERATING" || (e.flowKind !== "CASH_OUT" && e.flowKind !== "NON_CASH")) {
          issues.push(issue("EXPENSE_CLASS_INVALID", `modelPolicy.costTreatments.${e.eventId}`, "EXPENSE wajib OPERATING + CASH_OUT/NON_CASH."))
        }
      }
      // scrDenominator requires revenue:true
      if (e.scrDenominator && !e.revenue) {
        issues.push(issue("DENOMINATOR_REQUIRES_REVENUE", `events`, `Event ${e.eventId} denominator wajib revenue:true.`))
      }
      // scrNumerator requires EXPENSE or CAPITALIZE
      if (e.scrNumerator && t.kind === "NONE") {
        issues.push(issue("NUMERATOR_REQUIRES_RECOGNITION", `events`, `Event ${e.eventId} numerator wajib EXPENSE/CAPITALIZE.`))
      }
    }
  }

  // horizon length check
  if (isNonEmptyString(v.startPeriod) && asOf) {
    try {
      const start = parseLocalDate(`${v.startPeriod}-01`)
      const endMonth = `${asOf.slice(0, 7)}`
      const months = (Number(endMonth.slice(0, 4)) - start.year) * 12 + (Number(endMonth.slice(5, 7)) - start.month) + 1
      if (months < 1) issues.push(issue("INVALID_HORIZON", "horizon", "Horizon harus >= 1 bulan."))
      if (months > W08_MAX_HORIZON_MONTHS) issues.push(issue("HORIZON_TOO_LONG", "horizon", `Horizon maks ${W08_MAX_HORIZON_MONTHS} bulan.`))
    } catch {
      // already reported
    }
  }

  if (issues.length) return { ok: false, issues }

  return {
    ok: true,
    input: {
      clubId: (v.clubId as string).trim(),
      seasonId: (v.seasonId as string).trim(),
      resolvedContext: v.resolvedContext as ResolvedFiscalContext,
      asOfDate: asOf!,
      startPeriod: (v.startPeriod as string).trim(),
      openingCash: opening!,
      events,
      modelPolicy: mp!,
    },
  }
}

// ---------- period helpers (PROPOSED-DEFAULT as-of month-end) ----------

export function periodString(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`
}

export function nextPeriod(p: string): string {
  const [y, m] = p.split("-").map(Number)
  const abs = y * 12 + (m - 1) + 1
  return periodString(Math.floor(abs / 12), (abs % 12) + 1)
}

export function periodsBetween(startPeriod: string, asOfDate: string): string[] {
  const endPeriod = asOfDate.slice(0, 7)
  const out: string[] = []
  let cur = startPeriod
  while (cur <= endPeriod) {
    out.push(cur)
    if (cur === endPeriod) break
    cur = nextPeriod(cur)
  }
  return out
}

export function periodStartDate(p: string): string {
  return `${p}-01`
}

export function periodEndDateExclusive(p: string): string {
  return `${nextPeriod(p)}-01`
}

// ---------- amortization (exact minor units) ----------

export function amortize(totalMinor: string, durationMonths: number): string[] {
  // returns array of minor-unit strings, length durationMonths, residual in last
  if (durationMonths <= 0) throw new Error("INVALID_DURATION")
  const total = BigInt(totalMinor)
  const out: string[] = []
  let consumed = BigInt(0)
  for (let i = 0; i < durationMonths; i++) {
    if (i === durationMonths - 1) {
      out.push((total - consumed).toString())
    } else {
      const share = total / BigInt(durationMonths)
      out.push(share.toString())
      consumed += share
    }
  }
  return out
}

// ---------- role-safe serializer ----------

export const RESTRICTED_ROLES: ReadonlySet<string> = new Set(["SPO", "COA", "SEC"])
export const FULL_ROLES: ReadonlySet<string> = new Set(["OWN", "CEO", "FIN"])

export function isSupportedRole(role: string): role is W07Role {
  return FULL_ROLES.has(role) || RESTRICTED_ROLES.has(role)
}

// re-export for convenience
export type { ContractEvent, SourceKind, ValidationIssue } from "../w07/contracts.ts"
export type { ResolvedFiscalContext } from "../w07/calendar.ts"
export type { MoneyDTO } from "../w07/money.ts"