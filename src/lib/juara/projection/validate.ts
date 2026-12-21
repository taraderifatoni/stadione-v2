/**
 * W08 strict validation-before-aggregation. Validates schema, identity/context,
 * as-of month-end, horizon bounds, W07 events, treatment matrix, and schedules.
 * Returns fresh normalized DTOs and never mutates caller input.
 */

import { parseMoney, type MoneyDTO } from "../w07/money.ts"
import type { ResolvedFiscalContext } from "../w07/calendar.ts"
import {
  validateContractEvent,
  validateInstallmentIdentity,
  type ContractEvent,
} from "../w07/contracts.ts"
import { issue, type ProjectionIssue } from "./errors.ts"
import { isMonthEndDate, isValidPeriodString, monthsInHorizon } from "./calendar.ts"
import { rejectSupersedes } from "./supersede.ts"
import { validateModelPolicyV1, validateTreatmentMatrixV1 } from "./treatment.ts"
import {
  W08_MAX_HORIZON_MONTHS,
  W08_MODEL_VERSION,
  W08_POLICY_VERSION,
  type ModelPolicy,
  type ValidatedProjectionInput,
} from "./types.ts"

const INPUT_KEYS = new Set([
  "policyVersion",
  "modelVersion",
  "clubId",
  "seasonId",
  "resolvedContext",
  "asOfDate",
  "startPeriod",
  "openingCash",
  "events",
  "modelPolicy",
])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function validateProjectionInput(
  value: unknown
): { ok: true; input: ValidatedProjectionInput } | { ok: false; issues: ProjectionIssue[] } {
  const issues: ProjectionIssue[] = []
  if (!isPlainObject(value)) {
    return { ok: false, issues: [issue("INVALID_SCHEMA", "$", "Input wajib objek.")] }
  }
  const raw = value

  for (const key of Object.keys(raw)) {
    if (!INPUT_KEYS.has(key)) {
      issues.push(issue("INVALID_SCHEMA", key, `Field input tidak dikenal: ${key}.`))
    }
  }

  if (typeof raw.policyVersion !== "string" || raw.policyVersion.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "policyVersion", "policyVersion wajib string non-kosong."))
  } else if (raw.policyVersion !== W08_POLICY_VERSION) {
    issues.push(
      issue(
        "UNSUPPORTED_POLICY_VERSION",
        "policyVersion",
        `policyVersion harus ${W08_POLICY_VERSION}.`
      )
    )
  }
  if (typeof raw.modelVersion !== "string" || raw.modelVersion.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "modelVersion", "modelVersion wajib string non-kosong."))
  } else if (raw.modelVersion !== W08_MODEL_VERSION) {
    issues.push(
      issue("UNSUPPORTED_MODEL_VERSION", "modelVersion", `modelVersion harus ${W08_MODEL_VERSION}.`)
    )
  }

  let clubId: string | null = null
  if (typeof raw.clubId !== "string" || raw.clubId.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "clubId", "clubId wajib string non-kosong."))
  } else {
    clubId = raw.clubId.trim()
  }
  let seasonId: string | null = null
  if (typeof raw.seasonId !== "string" || raw.seasonId.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "seasonId", "seasonId wajib string non-kosong."))
  } else {
    seasonId = raw.seasonId.trim()
  }

  let resolvedContext: ResolvedFiscalContext | null = null
  if (!isPlainObject(raw.resolvedContext)) {
    issues.push(issue("INVALID_SCHEMA", "resolvedContext", "resolvedContext wajib objek."))
  } else {
    const contextRaw = raw.resolvedContext
    let contextOk = true
    for (const key of Object.keys(contextRaw)) {
      if (
        key !== "fiscalYearStartMonth" &&
        key !== "resolvedSeasonId" &&
        key !== "resolvedSeasonLabel"
      ) {
        issues.push(
          issue("INVALID_SCHEMA", `resolvedContext.${key}`, `Field konteks tidak dikenal: ${key}.`)
        )
        contextOk = false
      }
    }
    if (contextRaw.fiscalYearStartMonth !== 7) {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          "resolvedContext.fiscalYearStartMonth",
          "fiscalYearStartMonth wajib 7 (Juli)."
        )
      )
      contextOk = false
    }
    let resolvedSeasonId: string | undefined
    if (contextRaw.resolvedSeasonId !== undefined) {
      if (
        typeof contextRaw.resolvedSeasonId !== "string" ||
        contextRaw.resolvedSeasonId.trim().length === 0
      ) {
        issues.push(
          issue(
            "INVALID_SCHEMA",
            "resolvedContext.resolvedSeasonId",
            "resolvedSeasonId wajib string non-kosong."
          )
        )
        contextOk = false
      } else {
        resolvedSeasonId = contextRaw.resolvedSeasonId.trim()
        if (seasonId !== null && resolvedSeasonId !== seasonId) {
          issues.push(
            issue(
              "CROSS_CONTEXT_EVENT",
              "resolvedContext.resolvedSeasonId",
              "resolvedSeasonId tidak cocok dengan seasonId input."
            )
          )
          contextOk = false
        }
      }
    }
    let resolvedSeasonLabel: string | undefined
    if (contextRaw.resolvedSeasonLabel !== undefined) {
      if (typeof contextRaw.resolvedSeasonLabel !== "string") {
        issues.push(
          issue(
            "INVALID_SCHEMA",
            "resolvedContext.resolvedSeasonLabel",
            "resolvedSeasonLabel wajib string."
          )
        )
        contextOk = false
      } else {
        resolvedSeasonLabel = contextRaw.resolvedSeasonLabel
      }
    }
    if (contextOk) {
      const fresh: ResolvedFiscalContext = { fiscalYearStartMonth: 7 }
      if (resolvedSeasonId !== undefined) fresh.resolvedSeasonId = resolvedSeasonId
      if (resolvedSeasonLabel !== undefined) fresh.resolvedSeasonLabel = resolvedSeasonLabel
      resolvedContext = fresh
    }
  }

  let asOfDate: string | null = null
  if (typeof raw.asOfDate !== "string" || raw.asOfDate.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "asOfDate", "asOfDate wajib string YYYY-MM-DD."))
  } else if (!isMonthEndDate(raw.asOfDate)) {
    issues.push(
      issue(
        "INVALID_AS_OF_MONTH_END",
        "asOfDate",
        "asOfDate wajib tanggal valid dan hari terakhir bulan kalender."
      )
    )
  } else {
    asOfDate = raw.asOfDate
  }

  let startPeriod: string | null = null
  if (typeof raw.startPeriod !== "string" || raw.startPeriod.trim().length === 0) {
    issues.push(issue("INVALID_SCHEMA", "startPeriod", "startPeriod wajib string YYYY-MM."))
  } else if (!isValidPeriodString(raw.startPeriod)) {
    issues.push(issue("INVALID_HORIZON", "startPeriod", "startPeriod wajib YYYY-MM valid."))
  } else {
    startPeriod = raw.startPeriod
  }

  if (startPeriod !== null && asOfDate !== null) {
    const months = monthsInHorizon(startPeriod, asOfDate)
    if (months < 1 || months > W08_MAX_HORIZON_MONTHS) {
      issues.push(
        issue(
          "INVALID_HORIZON",
          "horizon",
          `Horizon wajib 1..${W08_MAX_HORIZON_MONTHS} bulan (startPeriod <= asOf month).`
        )
      )
    }
  }

  let openingCash: MoneyDTO | null = null
  try {
    openingCash = parseMoney(raw.openingCash)
  } catch {
    issues.push(issue("INVALID_SCHEMA", "openingCash", "openingCash wajib MoneyDTO valid."))
  }

  const events: ContractEvent[] = []
  let rawEventsArray: unknown[] | null = null
  if (!Array.isArray(raw.events)) {
    issues.push(issue("INVALID_SCHEMA", "events", "events wajib array."))
  } else {
    rawEventsArray = raw.events
    raw.events.forEach((rawEvent, index) => {
      const parsed = validateContractEvent(rawEvent)
      if (!parsed.ok) {
        for (const eventIssue of parsed.issues) {
          const code =
            eventIssue.code === "FINANCING_NOT_REVENUE"
              ? "INVALID_SCR_POLICY"
              : "INVALID_SCHEMA"
          const path =
            eventIssue.path === "$"
              ? `events[${index}]`
              : `events[${index}].${eventIssue.path}`
          issues.push(issue(code, path, `${eventIssue.code}: ${eventIssue.message}`))
        }
        return
      }
      events.push(parsed.event)
    })
  }

  if (rawEventsArray !== null && events.length === rawEventsArray.length) {
    events.forEach((event, index) => {
      if (clubId !== null && event.clubId !== clubId) {
        issues.push(
          issue(
            "CROSS_CONTEXT_EVENT",
            `events[${index}].clubId`,
            `Event ${event.eventId} klub berbeda dari input.`
          )
        )
      }
      if (seasonId !== null && event.seasonId !== seasonId) {
        issues.push(
          issue(
            "CROSS_CONTEXT_EVENT",
            `events[${index}].seasonId`,
            `Event ${event.eventId} musim berbeda dari input.`
          )
        )
      }
    })
    for (const identityIssue of validateInstallmentIdentity(events)) {
      const code =
        identityIssue.code === "DUPLICATE_EVENT_IDENTITY"
          ? "DUPLICATE_IDENTITY"
          : identityIssue.code === "CONFLICTING_REPLAY"
            ? "CONFLICTING_IDENTITY"
            : "INVALID_SCHEMA"
      issues.push(issue(code, identityIssue.path, identityIssue.message))
    }
    issues.push(...rejectSupersedes(events))
  }

  const policyResult = validateModelPolicyV1(raw.modelPolicy)
  let modelPolicy: ModelPolicy | null = null
  if (policyResult.ok) modelPolicy = policyResult.modelPolicy
  else issues.push(...policyResult.issues)

  if (
    rawEventsArray !== null &&
    events.length === rawEventsArray.length &&
    modelPolicy !== null &&
    startPeriod !== null
  ) {
    issues.push(...validateTreatmentMatrixV1(events, modelPolicy, startPeriod))
  }

  if (
    issues.length > 0 ||
    clubId === null ||
    seasonId === null ||
    resolvedContext === null ||
    asOfDate === null ||
    startPeriod === null ||
    openingCash === null ||
    modelPolicy === null
  ) {
    return { ok: false, issues }
  }

  return {
    ok: true,
    input: {
      clubId,
      seasonId,
      resolvedContext,
      asOfDate,
      startPeriod,
      openingCash,
      events,
      modelPolicy,
    },
  }
}
