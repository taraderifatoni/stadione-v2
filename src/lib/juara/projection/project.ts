/**
 * W08 monthly projection orchestrator. Pure deterministic numeric core plus the
 * public role-safe boundary. No DB, provider, route or UI dependency.
 */

import { moneyFromMinor, parseMoney } from "../w07/money.ts"
import type { ContractEvent, W07Role } from "../w07/contracts.ts"
import { issue, type ProjectionIssue } from "./errors.ts"
import { validateProjectionInput } from "./validate.ts"
import {
  classifyEventHorizon,
  nextPeriod,
  periodEndDateExclusive,
  periodStartDate,
  periodsBetween,
} from "./calendar.ts"
import {
  aggregateTotals,
  applyCashEvent,
  createEmptyPeriod,
  finalizeCashCarry,
} from "./cashflow.ts"
import {
  amortizeMinor,
  applyAmortization,
  applyEventRecognition,
} from "./recognition.ts"
import { computeScr } from "./scr.ts"
import { projectForRole } from "./role-safe.ts"
import {
  W08_MAX_HORIZON_MONTHS,
  W08_MODEL_VERSION,
  W08_POLICY_VERSION,
  type MonthlyProjectionDTO,
  type MonthlyProjectionPeriodDTO,
  type MonthlyProjectionResult,
  type ProjectionCompleteness,
  type ProjectionResult,
} from "./types.ts"

/** Defensive guard: every event about to be aggregated must actually be inside the horizon. */
export function guardIncludedEventsWithinHorizon(
  events: readonly ContractEvent[],
  startPeriod: string,
  asOfDate: string
): ProjectionIssue[] {
  const issues: ProjectionIssue[] = []
  events.forEach((event, index) => {
    const classification = classifyEventHorizon(event.effectiveDate, startPeriod, asOfDate)
    if (classification !== "INCLUDED") {
      issues.push(
        issue(
          "OUT_OF_HORIZON_INCLUDED",
          `events[${index}]:${event.eventId}`,
          `Event ${event.eventId} di luar horizon (${classification}) tidak boleh masuk totals.`
        )
      )
    }
  })
  return issues
}

export function projectMonthlyCore(input: unknown): MonthlyProjectionResult {
  const validated = validateProjectionInput(input)
  if (!validated.ok) return { ok: false, issues: validated.issues }
  const validatedInput = validated.input

  const periodKeys = periodsBetween(validatedInput.startPeriod, validatedInput.asOfDate)
  if (periodKeys.length < 1 || periodKeys.length > W08_MAX_HORIZON_MONTHS) {
    return {
      ok: false,
      issues: [issue("INVALID_HORIZON", "horizon", "Horizon tidak valid.")],
    }
  }

  const periodMap = new Map<string, MonthlyProjectionPeriodDTO>()
  for (const period of periodKeys) {
    periodMap.set(
      period,
      createEmptyPeriod(period, periodStartDate(period), periodEndDateExclusive(period))
    )
  }
  const horizonStartPeriod = periodKeys[0]
  const horizonEndPeriod = periodKeys[periodKeys.length - 1]

  const includedEvents: ContractEvent[] = []
  const excludedEvents: ProjectionCompleteness["excludedEvents"] = []
  for (const event of validatedInput.events) {
    const classification = classifyEventHorizon(
      event.effectiveDate,
      validatedInput.startPeriod,
      validatedInput.asOfDate
    )
    if (classification === "INCLUDED") {
      includedEvents.push(event)
    } else {
      excludedEvents.push({ eventId: event.eventId, reason: classification })
    }
  }

  const guardIssues = guardIncludedEventsWithinHorizon(
    includedEvents,
    validatedInput.startPeriod,
    validatedInput.asOfDate
  )
  if (guardIssues.length > 0) return { ok: false, issues: guardIssues }

  const unrecognizedAmortization: ProjectionCompleteness["unrecognizedAmortization"] = []
  let denominatorContributionCount = 0

  for (const event of includedEvents) {
    const treatment = validatedInput.modelPolicy.costTreatments[event.eventId]
    const effectivePeriod = event.effectiveDate.slice(0, 7)
    const period = periodMap.get(effectivePeriod)
    if (!period) {
      return {
        ok: false,
        issues: [
          issue(
            "OUT_OF_HORIZON_INCLUDED",
            `events:${event.eventId}`,
            `Event ${event.eventId} tidak memiliki bucket periode di horizon.`
          ),
        ],
      }
    }

    applyCashEvent(period, event, treatment)
    applyEventRecognition(period, event, treatment)
    if (event.scrDenominator) denominatorContributionCount += 1

    if (treatment.kind === "CAPITALIZE") {
      const schedule = treatment.schedule
      const amountMinor = parseMoney(event.amount).amountMinor
      const chunks = amortizeMinor(BigInt(amountMinor), schedule.durationMonths)
      let cursor = schedule.startPeriod
      let remaining = BigInt(0)
      for (const chunk of chunks) {
        if (cursor >= horizonStartPeriod && cursor <= horizonEndPeriod) {
          const target = periodMap.get(cursor)
          if (!target) {
            return {
              ok: false,
              issues: [
                issue(
                  "OUT_OF_HORIZON_INCLUDED",
                  `events:${event.eventId}`,
                  "Amortization period di luar bucket horizon."
                ),
              ],
            }
          }
          applyAmortization(target, event, treatment, moneyFromMinor(chunk.toString()))
        } else if (cursor > horizonEndPeriod) {
          remaining += chunk
        }
        cursor = nextPeriod(cursor)
      }
      if (remaining !== BigInt(0)) {
        unrecognizedAmortization.push({
          eventId: event.eventId,
          remainingMinor: remaining.toString(),
          reason: "SCHEDULE_EXTENDS_AFTER_AS_OF",
        })
      }
    }
  }

  const periods = periodKeys.map((period) => periodMap.get(period) as MonthlyProjectionPeriodDTO)
  for (const period of periods) {
    period.contributions.sort((a, b) =>
      a.contributionId < b.contributionId ? -1 : a.contributionId > b.contributionId ? 1 : 0
    )
  }

  finalizeCashCarry(periods, validatedInput.openingCash)
  const totals = aggregateTotals(periods)
  const scr = computeScr(
    totals.scrNumerator,
    totals.scrDenominator,
    denominatorContributionCount,
    validatedInput.modelPolicy.scrThresholdsBps
  )
  const unavailableFields: ProjectionCompleteness["unavailableFields"] =
    scr.status === "UNAVAILABLE"
      ? scr.unavailableFields.map((field) => ({ field, reason: scr.reason }))
      : []

  const completeness: ProjectionCompleteness = {
    status:
      excludedEvents.length > 0 || unrecognizedAmortization.length > 0
        ? "PARTIAL"
        : "COMPLETE",
    includedEventIds: includedEvents.map((event) => event.eventId),
    excludedEvents,
    unrecognizedAmortization,
    unavailableFields,
  }

  const output: MonthlyProjectionDTO = {
    policyVersion: W08_POLICY_VERSION,
    modelVersion: W08_MODEL_VERSION,
    clubId: validatedInput.clubId,
    seasonId: validatedInput.seasonId,
    resolvedContext: { ...validatedInput.resolvedContext },
    asOfDate: validatedInput.asOfDate,
    horizon: {
      startPeriod: horizonStartPeriod,
      endPeriodInclusive: horizonEndPeriod,
    },
    openingCash: parseMoney(validatedInput.openingCash),
    periods,
    totals,
    scr,
    completeness,
  }
  return { ok: true, output }
}

/** Public pure boundary: numeric core projected through the role-safe DTO allowlist. */
export function projectMonthly(input: unknown, role: W07Role): ProjectionResult {
  const core = projectMonthlyCore(input)
  if (!core.ok) return { ok: false, issues: core.issues }
  return projectForRole(core.output, role)
}
