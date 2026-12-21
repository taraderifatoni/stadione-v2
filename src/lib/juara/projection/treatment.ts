/**
 * W08 explicit cost-treatment policy validation and classification matrix.
 * Every event requires an explicit versioned treatment; no inference from labels/amounts.
 */

import type { ContractEvent } from "../w07/contracts.ts"
import { issue, type ProjectionIssue } from "./errors.ts"
import { isValidPeriodString } from "./calendar.ts"
import { validateScrThresholdsPolicy } from "./scr.ts"
import {
  W08_MODEL_VERSION,
  type CostTreatment,
  type ModelPolicy,
  type ScrThresholdsBps,
} from "./types.ts"

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function validateCostTreatmentV1(
  value: unknown,
  path: string
): { ok: true; treatment: CostTreatment } | { ok: false; issues: ProjectionIssue[] } {
  const issues: ProjectionIssue[] = []
  if (!isPlainObject(value)) {
    return { ok: false, issues: [issue("INVALID_SCHEMA", path, "CostTreatment wajib objek.")] }
  }
  const raw = value
  const keys = Object.keys(raw)
  if (typeof raw.kind !== "string" || raw.kind.trim().length === 0) {
    return { ok: false, issues: [issue("INVALID_SCHEMA", `${path}.kind`, "kind wajib string.")] }
  }
  if (raw.kind === "NONE") {
    if (keys.length !== 1 || keys[0] !== "kind") {
      issues.push(issue("INVALID_SCHEMA", path, "Treatment NONE hanya boleh memiliki field kind."))
    }
    if (issues.length > 0) return { ok: false, issues }
    return { ok: true, treatment: { kind: "NONE" } }
  }
  if (raw.kind === "EXPENSE") {
    const validKeys = keys.length === 2 && keys.includes("kind") && keys.includes("recognition")
    if (!validKeys) {
      issues.push(issue("INVALID_SCHEMA", path, "Treatment EXPENSE hanya boleh kind + recognition."))
    }
    if (raw.recognition !== "EFFECTIVE_MONTH") {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          `${path}.recognition`,
          "EXPENSE wajib recognition EFFECTIVE_MONTH."
        )
      )
    }
    if (issues.length > 0) return { ok: false, issues }
    return { ok: true, treatment: { kind: "EXPENSE", recognition: "EFFECTIVE_MONTH" } }
  }
  if (raw.kind === "CAPITALIZE") {
    const validTopKeys = keys.length === 2 && keys.includes("kind") && keys.includes("schedule")
    if (!validTopKeys) {
      issues.push(issue("INVALID_SCHEMA", path, "Treatment CAPITALIZE hanya boleh kind + schedule."))
    }
    if (!isPlainObject(raw.schedule)) {
      issues.push(issue("INVALID_SCHEMA", `${path}.schedule`, "schedule wajib objek."))
      return { ok: false, issues }
    }
    const schedule = raw.schedule
    const scheduleKeys = Object.keys(schedule)
    const validScheduleKeys =
      scheduleKeys.length === 3 &&
      scheduleKeys.includes("startPeriod") &&
      scheduleKeys.includes("durationMonths") &&
      scheduleKeys.includes("rounding")
    if (!validScheduleKeys) {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          `${path}.schedule`,
          "schedule wajib tepat startPeriod, durationMonths, rounding."
        )
      )
    }
    if (!isValidPeriodString(schedule.startPeriod)) {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          `${path}.schedule.startPeriod`,
          "startPeriod wajib YYYY-MM valid."
        )
      )
    }
    if (
      typeof schedule.durationMonths !== "number" ||
      !Number.isSafeInteger(schedule.durationMonths) ||
      schedule.durationMonths <= 0
    ) {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          `${path}.schedule.durationMonths`,
          "durationMonths wajib integer positif."
        )
      )
    }
    if (schedule.rounding !== "EXACT_MINOR_RESIDUAL_LAST") {
      issues.push(
        issue(
          "INVALID_SCHEMA",
          `${path}.schedule.rounding`,
          "rounding wajib EXACT_MINOR_RESIDUAL_LAST."
        )
      )
    }
    if (issues.length > 0) return { ok: false, issues }
    return {
      ok: true,
      treatment: {
        kind: "CAPITALIZE",
        schedule: {
          startPeriod: schedule.startPeriod as string,
          durationMonths: schedule.durationMonths as number,
          rounding: "EXACT_MINOR_RESIDUAL_LAST",
        },
      },
    }
  }
  return {
    ok: false,
    issues: [issue("UNKNOWN_TREATMENT", `${path}.kind`, `Treatment kind tidak dikenal: ${raw.kind}.`)],
  }
}

const MODEL_POLICY_KEYS = ["modelVersion", "costTreatments", "scrThresholdsBps"] as const

export function validateModelPolicyV1(
  value: unknown
): { ok: true; modelPolicy: ModelPolicy } | { ok: false; issues: ProjectionIssue[] } {
  const issues: ProjectionIssue[] = []
  if (!isPlainObject(value)) {
    return { ok: false, issues: [issue("INVALID_SCHEMA", "modelPolicy", "modelPolicy wajib objek.")] }
  }
  for (const key of Object.keys(value)) {
    if (!(MODEL_POLICY_KEYS as readonly string[]).includes(key)) {
      issues.push(issue("INVALID_SCHEMA", `modelPolicy.${key}`, `Field modelPolicy tidak dikenal: ${key}.`))
    }
  }
  for (const key of MODEL_POLICY_KEYS) {
    if (!(key in value)) {
      issues.push(issue("INVALID_SCHEMA", `modelPolicy.${key}`, `Field modelPolicy.${key} wajib ada.`))
    }
  }
  if (typeof value.modelVersion !== "string") {
    if ("modelVersion" in value) {
      issues.push(issue("INVALID_SCHEMA", "modelPolicy.modelVersion", "modelVersion wajib string."))
    }
  } else if (value.modelVersion !== W08_MODEL_VERSION) {
    issues.push(
      issue(
        "UNSUPPORTED_MODEL_VERSION",
        "modelPolicy.modelVersion",
        `modelVersion harus ${W08_MODEL_VERSION}.`
      )
    )
  }

  const costTreatments: Record<string, CostTreatment> = {}
  if (!isPlainObject(value.costTreatments)) {
    if ("costTreatments" in value) {
      issues.push(issue("INVALID_SCHEMA", "modelPolicy.costTreatments", "costTreatments wajib objek."))
    }
  } else {
    for (const [eventId, rawTreatment] of Object.entries(value.costTreatments)) {
      if (eventId.trim().length === 0 || eventId !== eventId.trim()) {
        issues.push(
          issue(
            "INVALID_SCHEMA",
            `modelPolicy.costTreatments.${eventId}`,
            "Kunci costTreatments wajib eventId non-kosong tanpa spasi tepi."
          )
        )
        continue
      }
      const parsed = validateCostTreatmentV1(
        rawTreatment,
        `modelPolicy.costTreatments.${eventId}`
      )
      if (parsed.ok) costTreatments[eventId] = parsed.treatment
      else issues.push(...parsed.issues)
    }
  }

  let thresholds: ScrThresholdsBps | null = null
  if ("scrThresholdsBps" in value) {
    const parsedThresholds = validateScrThresholdsPolicy(value.scrThresholdsBps)
    if (parsedThresholds.ok) thresholds = parsedThresholds.thresholds
    else issues.push(...parsedThresholds.issues)
  }

  if (issues.length > 0 || thresholds === null) return { ok: false, issues }
  return {
    ok: true,
    modelPolicy: {
      modelVersion: W08_MODEL_VERSION,
      costTreatments,
      scrThresholdsBps: thresholds,
    },
  }
}

/**
 * Treatment coverage (exactly the normalized event IDs) plus approved v1 matrix:
 * - FINANCING = NONE with all revenue/SCR flags false.
 * - CAPITALIZE = INVESTING + CASH_OUT, no revenue/denominator, explicit schedule.
 * - EXPENSE = OPERATING + (CASH_OUT or NON_CASH).
 * - scrDenominator requires revenue:true; scrNumerator requires EXPENSE or CAPITALIZE.
 * - A CAPITALIZE schedule may not start before the horizon (no opening NBV input).
 */
export function validateTreatmentMatrixV1(
  events: readonly ContractEvent[],
  modelPolicy: ModelPolicy,
  horizonStartPeriod: string
): ProjectionIssue[] {
  const issues: ProjectionIssue[] = []
  const eventIds = new Set(events.map((event) => event.eventId))
  const treatmentIds = Object.keys(modelPolicy.costTreatments)
  for (const event of events) {
    if (!Object.prototype.hasOwnProperty.call(modelPolicy.costTreatments, event.eventId)) {
      issues.push(
        issue(
          "UNKNOWN_TREATMENT",
          `modelPolicy.costTreatments.${event.eventId}`,
          `Treatment untuk event ${event.eventId} hilang.`
        )
      )
    }
  }
  for (const id of treatmentIds) {
    if (!eventIds.has(id)) {
      issues.push(
        issue(
          "UNKNOWN_TREATMENT",
          `modelPolicy.costTreatments.${id}`,
          `Treatment untuk event tidak dikenal: ${id}.`
        )
      )
    }
  }

  for (const event of events) {
    const treatment = modelPolicy.costTreatments[event.eventId]
    if (!treatment) continue
    const treatmentPath = `modelPolicy.costTreatments.${event.eventId}`

    if (event.cashClass === "FINANCING") {
      if (treatment.kind !== "NONE") {
        issues.push(
          issue(
            "INVALID_TREATMENT_MATRIX",
            treatmentPath,
            "FINANCING wajib treatment NONE."
          )
        )
      }
      if (event.revenue || event.scrNumerator || event.scrDenominator) {
        issues.push(
          issue(
            "INVALID_SCR_POLICY",
            treatmentPath,
            "FINANCING tidak boleh revenue atau flag SCR."
          )
        )
      }
    }

    if (treatment.kind === "CAPITALIZE") {
      if (event.cashClass !== "INVESTING" || event.flowKind !== "CASH_OUT") {
        issues.push(
          issue(
            "INVALID_TREATMENT_MATRIX",
            treatmentPath,
            "CAPITALIZE wajib INVESTING + CASH_OUT."
          )
        )
      }
      if (event.revenue || event.scrDenominator) {
        issues.push(
          issue(
            "INVALID_TREATMENT_MATRIX",
            treatmentPath,
            "CAPITALIZE tidak boleh revenue atau denominator SCR."
          )
        )
      }
      if (treatment.schedule.startPeriod < horizonStartPeriod) {
        issues.push(
          issue(
            "NO_OPENING_NBV",
            `${treatmentPath}.schedule.startPeriod`,
            "CAPITALIZE schedule mulai sebelum horizon tanpa input opening NBV."
          )
        )
      }
    }

    if (treatment.kind === "EXPENSE") {
      if (
        event.cashClass !== "OPERATING" ||
        (event.flowKind !== "CASH_OUT" && event.flowKind !== "NON_CASH")
      ) {
        issues.push(
          issue(
            "INVALID_TREATMENT_MATRIX",
            treatmentPath,
            "EXPENSE wajib OPERATING + (CASH_OUT atau NON_CASH)."
          )
        )
      }
    }

    if (event.scrDenominator && !event.revenue) {
      issues.push(
        issue(
          "INVALID_SCR_POLICY",
          `events.${event.eventId}.scrDenominator`,
          "scrDenominator wajib revenue:true."
        )
      )
    }
    if (
      event.scrNumerator &&
      treatment.kind !== "EXPENSE" &&
      treatment.kind !== "CAPITALIZE"
    ) {
      issues.push(
        issue(
          "INVALID_SCR_POLICY",
          `events.${event.eventId}.scrNumerator`,
          "scrNumerator wajib treatment EXPENSE atau CAPITALIZE."
        )
      )
    }
  }
  return issues
}
