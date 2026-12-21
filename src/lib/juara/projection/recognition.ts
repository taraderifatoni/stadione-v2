/**
 * W08 recognition helpers: amortization, revenue/expense recognition, SCR flags and provenance rows.
 * Pure integer minor-unit arithmetic; no floating point.
 */

import { addMoney, moneyFromMinor, parseMoney, type MoneyDTO } from "../w07/money.ts"
import type { ContractEvent } from "../w07/contracts.ts"
import {
  W08_MODEL_VERSION,
  W08_POLICY_VERSION,
  type CostTreatment,
  type MonthlyProjectionPeriodDTO,
  type ProjectionComponent,
  type ProjectionContributionDTO,
} from "./types.ts"

/**
 * Exact integer minor-unit amortization: each non-final month gets the truncated
 * share; the final scheduled month receives the residual. Negative totals use the
 * same rule (BigInt division truncates toward zero).
 */
export function amortizeMinor(amountMinor: bigint, durationMonths: number): bigint[] {
  if (typeof durationMonths !== "number" || !Number.isSafeInteger(durationMonths) || durationMonths <= 0) {
    throw new RangeError("durationMonths wajib integer positif")
  }
  const share = amountMinor / BigInt(durationMonths)
  const parts: bigint[] = []
  let consumed = BigInt(0)
  for (let i = 0; i < durationMonths - 1; i++) {
    parts.push(share)
    consumed += share
  }
  parts.push(amountMinor - consumed)
  return parts
}

export function amortizeMoney(amount: MoneyDTO, durationMonths: number): MoneyDTO[] {
  const parsed = parseMoney(amount)
  return amortizeMinor(BigInt(parsed.amountMinor), durationMonths).map((part) =>
    moneyFromMinor(part.toString())
  )
}

export function buildContribution(
  event: ContractEvent,
  treatment: CostTreatment,
  component: ProjectionComponent,
  period: string,
  amountInput: MoneyDTO,
  derived: boolean
): ProjectionContributionDTO {
  const amount = parseMoney(amountInput)
  const row: ProjectionContributionDTO = {
    contributionId: `${event.eventId}#${component}#${period}`,
    eventId: event.eventId,
    sourceKind: derived ? "DERIVED_ONLY" : event.sourceKind,
    sourceLabel: event.sourceLabel,
    sourceRef: event.sourceRef,
    classification: treatment.kind,
    component,
    period,
    amount,
    units: "IDR_MINOR",
    policyVersion: W08_POLICY_VERSION,
    modelVersion: W08_MODEL_VERSION,
  }
  if (derived) row.derivedFromEventId = event.eventId
  return row
}

/** Revenue, EXPENSE treatment, and EXPENSE-year SCR numerator/denominator flags in effective month. */
export function applyEventRecognition(
  period: MonthlyProjectionPeriodDTO,
  event: ContractEvent,
  treatment: CostTreatment
): void {
  const amount = parseMoney(event.amount)
  if (event.revenue) {
    period.recognizedRevenue = addMoney(period.recognizedRevenue, amount)
    period.contributions.push(
      buildContribution(event, treatment, "REVENUE", period.period, amount, false)
    )
  }
  if (treatment.kind === "EXPENSE") {
    period.recognizedExpense = addMoney(period.recognizedExpense, amount)
    period.contributions.push(
      buildContribution(event, treatment, "EXPENSE", period.period, amount, false)
    )
    if (event.scrNumerator) {
      period.scrNumerator = addMoney(period.scrNumerator, amount)
      period.contributions.push(
        buildContribution(event, treatment, "SCR_NUMERATOR", period.period, amount, false)
      )
    }
  }
  if (event.scrDenominator) {
    period.scrDenominator = addMoney(period.scrDenominator, amount)
    period.contributions.push(
      buildContribution(event, treatment, "SCR_DENOMINATOR", period.period, amount, false)
    )
  }
}

/** Derived monthly amortization for a CAPITALIZE event (never the full amount as expense). */
export function applyAmortization(
  period: MonthlyProjectionPeriodDTO,
  event: ContractEvent,
  treatment: CostTreatment,
  scheduledAmount: MoneyDTO
): void {
  const amount = parseMoney(scheduledAmount)
  period.recognizedExpense = addMoney(period.recognizedExpense, amount)
  period.contributions.push(
    buildContribution(event, treatment, "AMORTIZATION", period.period, amount, true)
  )
  if (event.scrNumerator) {
    period.scrNumerator = addMoney(period.scrNumerator, amount)
    period.contributions.push(
      buildContribution(event, treatment, "SCR_NUMERATOR", period.period, amount, true)
    )
  }
}
