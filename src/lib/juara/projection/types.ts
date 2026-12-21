/**
 * W08 monthly projection DTOs — pure contract over the accepted W07 event/money/calendar types.
 * No DB, provider, route or UI dependency.
 */

import type { ContractEvent, SourceKind, W07Role } from "../w07/contracts.ts"
import type { ResolvedFiscalContext } from "../w07/calendar.ts"
import type { MoneyDTO } from "../w07/money.ts"
import type { ProjectionIssue } from "./errors.ts"

export type { W07Role }

export const W08_POLICY_VERSION = "w08-monthly-projection-v1"
export const W08_MODEL_VERSION = "w08-monthly-model-v1"
export const W08_MAX_HORIZON_MONTHS = 120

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

export interface ScrThresholdsBps {
  greenMax: number
  yellowMax: number
}

export interface ModelPolicy {
  modelVersion: typeof W08_MODEL_VERSION
  costTreatments: Record<string, CostTreatment>
  scrThresholdsBps: ScrThresholdsBps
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
}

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

export type ProjectionComponent =
  | "CASH_IN"
  | "CASH_OUT"
  | "REVENUE"
  | "EXPENSE"
  | "AMORTIZATION"
  | "SCR_NUMERATOR"
  | "SCR_DENOMINATOR"

export interface ProjectionContributionDTO {
  contributionId: string // `${eventId}#${component}#${period}`
  eventId: string
  derivedFromEventId?: string
  sourceKind: SourceKind
  sourceLabel: string
  sourceRef: string
  classification: CostTreatment["kind"]
  component: ProjectionComponent
  period: string
  amount: MoneyDTO
  units: "IDR_MINOR"
  policyVersion: string
  modelVersion: string
}

export interface MonthlyProjectionPeriodDTO {
  period: string // YYYY-MM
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
  excludedEvents: Array<{
    eventId: string
    reason: "BEFORE_HORIZON" | "AFTER_AS_OF"
  }>
  unrecognizedAmortization: Array<{
    eventId: string
    remainingMinor: string
    reason: "SCHEDULE_EXTENDS_AFTER_AS_OF"
  }>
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

export type MonthlyProjectionResult =
  | { ok: true; output: MonthlyProjectionDTO }
  | { ok: false; issues: ProjectionIssue[] }

export type ProjectionResult =
  | { ok: true; output: RoleSafeProjectionDTO }
  | { ok: false; issues: ProjectionIssue[] }
