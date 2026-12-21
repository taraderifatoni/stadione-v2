/**
 * W08 projection calendar helpers. Pure deterministic period/date boundaries.
 * Dates are strict YYYY-MM-DD (W07 LocalDate); periods are YYYY-MM.
 */

import { endOfMonth, formatLocalDate, parseLocalDate } from "../w07/calendar.ts"

const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/

export function isValidPeriodString(value: unknown): value is string {
  if (typeof value !== "string") return false
  const match = PERIOD_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  return year >= 1 && year <= 9999
}

/** True only for a strict valid date equal to the last calendar day of its month. */
export function isMonthEndDate(value: unknown): boolean {
  if (typeof value !== "string") return false
  try {
    const parsed = parseLocalDate(value)
    return formatLocalDate(parsed) === endOfMonth(value)
  } catch {
    return false
  }
}

function parsePeriod(period: string): { year: number; month: number } {
  if (!isValidPeriodString(period)) throw new RangeError(`INVALID_PERIOD:${String(period)}`)
  const match = PERIOD_RE.exec(period)
  if (!match) throw new RangeError(`INVALID_PERIOD:${String(period)}`)
  return { year: Number(match[1]), month: Number(match[2]) }
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0")
}

export function periodStartDate(period: string): string {
  parsePeriod(period)
  return `${period}-01`
}

export function nextPeriod(period: string): string {
  const { year, month } = parsePeriod(period)
  const absolute = year * 12 + (month - 1) + 1
  const nextYear = Math.floor(absolute / 12)
  const nextMonth = (absolute % 12) + 1
  if (nextYear < 1 || nextYear > 9999) throw new RangeError("INVALID_DATE_RANGE")
  return `${pad(nextYear, 4)}-${pad(nextMonth, 2)}`
}

export function periodEndDateExclusive(period: string): string {
  return `${nextPeriod(period)}-01`
}

export function monthsInHorizon(startPeriod: string, asOfDate: string): number {
  const start = parsePeriod(startPeriod)
  const endPeriod = `${asOfDate.slice(0, 7)}`
  const end = parsePeriod(endPeriod)
  return (end.year - start.year) * 12 + (end.month - start.month) + 1
}

export function periodsBetween(startPeriod: string, asOfDate: string): string[] {
  parsePeriod(startPeriod)
  const endPeriod = `${asOfDate.slice(0, 7)}`
  parsePeriod(endPeriod)
  const periods: string[] = []
  let current = startPeriod
  while (current <= endPeriod) {
    periods.push(current)
    if (current === endPeriod) break
    current = nextPeriod(current)
  }
  return periods
}

export type HorizonClassification = "INCLUDED" | "BEFORE_HORIZON" | "AFTER_AS_OF"

/** Event effectiveDate is inclusive at horizon start and inclusive at as-of. */
export function classifyEventHorizon(
  effectiveDate: string,
  startPeriod: string,
  asOfDate: string
): HorizonClassification {
  const horizonStartDate = periodStartDate(startPeriod)
  if (effectiveDate < horizonStartDate) return "BEFORE_HORIZON"
  if (effectiveDate > asOfDate) return "AFTER_AS_OF"
  return "INCLUDED"
}
