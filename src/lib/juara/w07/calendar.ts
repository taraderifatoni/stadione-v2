/**
 * W07 pure calendar helpers. Fixed Asia/Jakarta offset (+07:00, no DST),
 * strict LocalDate, half-open periods, EOM/leap policies and explicit fiscal
 * context. No season authority is inferred from any input string.
 */

export interface LocalDate {
  year: number
  month: number
  day: number
}

export interface JakartaInstant {
  date: LocalDate
  hour: number
  minute: number
  second: number
  /** Millisecond contract: 1–3 fractional digits are preserved exactly; >3 is rejected. */
  millisecond: number
  offset: "+07:00"
  epochMs: number
}

export interface Period {
  startDate: string
  endDateExclusive: string
}

/** W07 versioned policy: fiscal year starts in July, resolved by the caller. */
export interface ResolvedFiscalContext {
  fiscalYearStartMonth: number
  /** Opaque, already authorised upstream; never parsed or inferred from a date. */
  resolvedSeasonId?: string
  resolvedSeasonLabel?: string
}

export interface FiscalPeriod extends Period {
  label: string
  seasonLabel: string | null
  seasonAuthority: "RESOLVED_CONTEXT" | "NONE"
}

export class CalendarError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = "CalendarError"
    this.code = code
  }
}

function fail(code: string, message: string): never {
  throw new CalendarError(code, message)
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const INSTANT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\+07:00$/
const OFFSET_MS = 7 * 60 * 60 * 1000

export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || year < 1 || year > 9999) fail("INVALID_DATE", "Tahun di luar rentang")
  if (!Number.isInteger(month) || month < 1 || month > 12) fail("INVALID_DATE", "Bulan di luar rentang")
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [1, 3, 5, 7, 8, 10, 12].includes(month) ? 31 : 30
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0")
}

export function formatLocalDate(date: LocalDate): string {
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`
}

export function parseLocalDate(value: unknown): LocalDate {
  if (typeof value !== "string") fail("INVALID_DATE_FORMAT", "Tanggal wajib string")
  const match = DATE_RE.exec(value)
  if (!match) fail("INVALID_DATE_FORMAT", "Tanggal wajib YYYY-MM-DD")
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1 || year > 9999 || month < 1 || month > 12) fail("INVALID_DATE", "Tanggal di luar rentang")
  if (day < 1 || day > daysInMonth(year, month)) fail("INVALID_DATE", "Hari tidak valid untuk bulan ini")
  return { year, month, day }
}

export function parseJakartaInstant(value: unknown): JakartaInstant {
  if (typeof value !== "string") fail("INVALID_INSTANT_FORMAT", "Instant wajib string")
  const match = INSTANT_RE.exec(value)
  if (!match) fail("INVALID_INSTANT_FORMAT", "Instant wajib ISO +07:00 (Asia/Jakarta)")
  const fraction = match[7]
  if (fraction !== undefined && fraction.length > 3) {
    fail("UNSUPPORTED_INSTANT_PRECISION", "Hanya 1–3 digit fraksi detik yang didukung")
  }
  const millisecond = fraction === undefined ? 0 : Number(fraction.padEnd(3, "0"))
  const date = parseLocalDate(`${match[1]}-${match[2]}-${match[3]}`)
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  if (hour > 23 || minute > 59 || second > 59) fail("INVALID_INSTANT", "Waktu di luar rentang")
  const utc = new Date(0)
  utc.setUTCFullYear(date.year, date.month - 1, date.day)
  utc.setUTCHours(hour, minute, second, millisecond)
  return { date, hour, minute, second, millisecond, offset: "+07:00", epochMs: utc.getTime() - OFFSET_MS }
}

export function makePeriod(startValue: unknown, endValueExclusive: unknown): Period {
  const start = parseLocalDate(startValue)
  const end = parseLocalDate(endValueExclusive)
  const s = formatLocalDate(start)
  const e = formatLocalDate(end)
  if (s >= e) fail("INVALID_PERIOD", "Periode half-open harus start < end")
  return { startDate: s, endDateExclusive: e }
}

export function containsDate(period: Period, value: unknown): boolean {
  if (!period || typeof period !== "object") fail("INVALID_PERIOD", "Periode tidak valid")
  const date = formatLocalDate(parseLocalDate(value))
  const start = formatLocalDate(parseLocalDate(period.startDate))
  const end = formatLocalDate(parseLocalDate(period.endDateExclusive))
  if (start >= end) fail("INVALID_PERIOD", "Periode half-open harus start < end")
  return date >= start && date < end
}

export function addMonths(value: unknown, months: number): string {
  if (!Number.isInteger(months)) fail("INVALID_MONTHS", "Jumlah bulan wajib integer")
  const date = parseLocalDate(value)
  const absolute = date.year * 12 + (date.month - 1) + months
  const year = Math.floor(absolute / 12)
  const month = (absolute % 12) + 1
  if (year < 1 || year > 9999) fail("INVALID_DATE_RANGE", "Hasil di luar rentang tahun")
  return formatLocalDate({ year, month, day: Math.min(date.day, daysInMonth(year, month)) })
}

export function endOfMonth(value: unknown): string {
  const date = parseLocalDate(value)
  return formatLocalDate({ year: date.year, month: date.month, day: daysInMonth(date.year, date.month) })
}

export function assertResolvedFiscalContext(value: unknown): asserts value is ResolvedFiscalContext {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("INVALID_FISCAL_CONTEXT", "Konteks fiskal wajib objek")
  const ctx = value as Record<string, unknown>
  if (ctx.fiscalYearStartMonth !== 7) fail("UNSUPPORTED_FISCAL_START", "W07 hanya mendukung awal tahun fiskal Juli")
  if (ctx.resolvedSeasonId !== undefined) {
    if (typeof ctx.resolvedSeasonId !== "string" || ctx.resolvedSeasonId.trim().length === 0) {
      fail("INVALID_SEASON_CONTEXT", "resolvedSeasonId harus string nonempty atau absen")
    }
  }
  if (ctx.resolvedSeasonLabel !== undefined && typeof ctx.resolvedSeasonLabel !== "string") {
    fail("INVALID_SEASON_CONTEXT", "resolvedSeasonLabel harus string atau absen")
  }
}

/** Label fiskal murni dari tanggal + konteks eksplisit; bukan otoritas musim. */
export function fiscalYearLabel(value: unknown, context: ResolvedFiscalContext): string {
  assertResolvedFiscalContext(context)
  const date = parseLocalDate(value)
  const startYear = date.month >= context.fiscalYearStartMonth ? date.year : date.year - 1
  if (startYear < 1 || startYear + 1 > 9999) fail("INVALID_DATE_RANGE", "Tahun fiskal di luar rentang")
  return `${pad(startYear, 4)}/${pad(startYear + 1, 4)}`
}

/** Season label is echoed only from resolved context; it is never inferred. */
export function fiscalPeriod(value: unknown, context: ResolvedFiscalContext): FiscalPeriod {
  const label = fiscalYearLabel(value, context)
  const startYear = Number(label.slice(0, 4))
  return {
    label,
    startDate: `${label.slice(0, 4)}-07-01`,
    endDateExclusive: `${pad(startYear + 1, 4)}-07-01`,
    seasonLabel: context.resolvedSeasonLabel ?? null,
    seasonAuthority: context.resolvedSeasonLabel === undefined ? "NONE" : "RESOLVED_CONTEXT",
  }
}


/** Compatibility aliases for the canonical W07 API. */
export const parseInstant = parseJakartaInstant

export interface ResolvedPeriod {
  fiscalYear: number
  fiscalMonth: number
  dayOfMonth: number
  daysInMonth: number
  startDate: string
  endDateExclusive: string
  seasonId: string | null
  seasonAuthority: "RESOLVED_CONTEXT" | "NONE"
}

/** Resolve an instant into a half-open monthly fiscal period with explicit context. */
export function resolvePeriod(instantValue: unknown, contextValue: unknown): ResolvedPeriod {
  assertResolvedFiscalContext(contextValue)
  const context = contextValue
  const instant = parseJakartaInstant(instantValue)
  const date = instant.date
  const fiscalYear = date.month >= context.fiscalYearStartMonth ? date.year : date.year - 1
  const fiscalMonth = ((date.month - context.fiscalYearStartMonth + 12) % 12) + 1
  const monthStart = `${pad(date.year, 4)}-${pad(date.month, 2)}-01`
  const nextMonth = addMonths(monthStart, 1)
  const start = `${monthStart}T00:00:00+07:00`
  const end = `${nextMonth}T00:00:00+07:00`
  return {
    fiscalYear, fiscalMonth, dayOfMonth: date.day, daysInMonth: daysInMonth(date.year, date.month),
    startDate: start, endDateExclusive: end,
    seasonId: context.resolvedSeasonId ?? null,
    seasonAuthority: context.resolvedSeasonId === undefined ? "NONE" : "RESOLVED_CONTEXT",
  }
}
