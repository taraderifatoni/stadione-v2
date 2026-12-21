/**
 * W08 SCR window calculation. Uses recognized horizon totals, explicit versioned
 * thresholds, and exact integer arithmetic. No defaults for missing/zero/negative denominators.
 */

import { parseMoney, type MoneyDTO } from "../w07/money.ts"
import { issue, type ProjectionIssue } from "./errors.ts"
import type { ScrResult, ScrThresholdsBps } from "./types.ts"

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function validateScrThresholdsPolicy(
  value: unknown,
  path = "modelPolicy.scrThresholdsBps"
): { ok: true; thresholds: ScrThresholdsBps } | { ok: false; issues: ProjectionIssue[] } {
  const issues: ProjectionIssue[] = []
  if (!isPlainObject(value)) {
    return { ok: false, issues: [issue("INVALID_SCR_POLICY", path, "scrThresholdsBps wajib objek.")] }
  }
  for (const key of Object.keys(value)) {
    if (key !== "greenMax" && key !== "yellowMax") {
      issues.push(issue("INVALID_SCR_POLICY", `${path}.${key}`, `Field threshold tidak dikenal: ${key}.`))
    }
  }
  const greenMax = value.greenMax
  const yellowMax = value.yellowMax
  const validBps = (v: unknown): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 10000
  if (!validBps(greenMax)) {
    issues.push(issue("INVALID_SCR_POLICY", `${path}.greenMax`, "greenMax wajib integer bps 0..10000."))
  }
  if (!validBps(yellowMax)) {
    issues.push(issue("INVALID_SCR_POLICY", `${path}.yellowMax`, "yellowMax wajib integer bps 0..10000."))
  }
  if (validBps(greenMax) && validBps(yellowMax) && greenMax > yellowMax) {
    issues.push(issue("INVALID_SCR_POLICY", path, "greenMax harus <= yellowMax."))
  }
  if (issues.length > 0) return { ok: false, issues }
  return { ok: true, thresholds: { greenMax: greenMax as number, yellowMax: yellowMax as number } }
}

/** Exact half-up rounding (ties away from zero) of numerator*10000/denominator in bps. */
export function roundRatioBps(numeratorMinor: bigint, denominatorMinor: bigint): string {
  if (denominatorMinor === BigInt(0)) throw new RangeError("DENOMINATOR_ZERO")
  const negative = numeratorMinor < BigInt(0)
  const absNumerator = negative ? -numeratorMinor : numeratorMinor
  const absDenominator = denominatorMinor < BigInt(0) ? -denominatorMinor : denominatorMinor
  const scaled = absNumerator * BigInt(10000)
  let quotient = scaled / absDenominator
  const remainder = scaled % absDenominator
  if (remainder * BigInt(2) >= absDenominator) quotient += BigInt(1)
  if (quotient === BigInt(0)) return "0"
  return negative ? `-${quotient.toString()}` : quotient.toString()
}

/**
 * SCR over the whole horizon window.
 * DENOMINATOR_MISSING = no included denominator-flagged contribution.
 * ZERO / NEGATIVE = included contribution(s) exist but sum to zero/negative.
 */
export function computeScr(
  numeratorInput: MoneyDTO,
  denominatorInput: MoneyDTO,
  denominatorContributionCount: number,
  thresholdsInput: { greenMax: number; yellowMax: number }
): ScrResult {
  const numerator = parseMoney(numeratorInput)
  const denominator = parseMoney(denominatorInput)
  const thresholds: ScrThresholdsBps = {
    greenMax: thresholdsInput.greenMax,
    yellowMax: thresholdsInput.yellowMax,
  }
  if (denominatorContributionCount === 0) {
    return {
      status: "UNAVAILABLE",
      reason: "DENOMINATOR_MISSING",
      numerator,
      unavailableFields: ["scrDenominator"],
    }
  }
  const denominatorMinor = BigInt(denominator.amountMinor)
  if (denominatorMinor === BigInt(0)) {
    return {
      status: "UNAVAILABLE",
      reason: "DENOMINATOR_ZERO",
      numerator,
      denominator,
      unavailableFields: ["scrDenominator"],
    }
  }
  if (denominatorMinor < BigInt(0)) {
    return {
      status: "UNAVAILABLE",
      reason: "DENOMINATOR_NEGATIVE",
      numerator,
      denominator,
      unavailableFields: ["scrDenominator"],
    }
  }
  const numeratorMinor = BigInt(numerator.amountMinor)
  const scaledNumerator = numeratorMinor * BigInt(10000)
  const zone: "GREEN" | "YELLOW" | "RED" =
    scaledNumerator <= BigInt(thresholds.greenMax) * denominatorMinor
      ? "GREEN"
      : scaledNumerator <= BigInt(thresholds.yellowMax) * denominatorMinor
        ? "YELLOW"
        : "RED"
  return {
    status: "AVAILABLE",
    numerator,
    denominator,
    roundedRatioBps: roundRatioBps(numeratorMinor, denominatorMinor),
    zone,
    thresholdsBps: thresholds,
  }
}
