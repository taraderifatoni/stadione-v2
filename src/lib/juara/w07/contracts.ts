import { createHash } from "node:crypto"
import { parseLocalDate } from "./calendar.ts"
import { addMoney, parseMoney, subtractMoney, type MoneyDTO } from "./money.ts"

export const W07_POLICY_VERSION = "w07-money-calendar-v1"

export type CashClass = "OPERATING" | "INVESTING" | "FINANCING"
export type FlowKind = "CASH_IN" | "CASH_OUT" | "NON_CASH"
export type SourceKind = "TEMPLATE_PRD" | "INPUT_MANUAL_KLUB" | "DERIVED_ONLY"

export interface PolicyAssumption {
  id: string
  version: string
  value: string | number | boolean
  sourceLabel: string
  decisionRef: string
}

export interface CountDTO { kind: "COUNT"; value: number }
export interface PercentDTO { kind: "PERCENT"; basisPoints: number }

export interface ContractEvent {
  eventId: string
  sourceKind: SourceKind
  sourceLabel: string
  sourceRef: string
  clubId: string
  seasonId: string
  effectiveDate: string
  cashClass: CashClass
  flowKind: FlowKind
  amount: MoneyDTO
  revenue: boolean
  scrNumerator: boolean
  scrDenominator: boolean
  assumptions: PolicyAssumption[]
  supersedes?: string
}

export interface ValidationIssue { code: string; path: string; message: string }

const CASH = new Set<CashClass>(["OPERATING", "INVESTING", "FINANCING"])
const FLOW = new Set<FlowKind>(["CASH_IN", "CASH_OUT", "NON_CASH"])
const SOURCE = new Set<SourceKind>(["TEMPLATE_PRD", "INPUT_MANUAL_KLUB", "DERIVED_ONLY"])
const EVENT_KEYS = new Set([
  "eventId", "sourceKind", "sourceLabel", "sourceRef", "clubId", "seasonId", "effectiveDate",
  "cashClass", "flowKind", "amount", "revenue", "scrNumerator", "scrDenominator", "assumptions", "supersedes",
])
const ASSUMPTION_KEYS = new Set(["id", "version", "value", "sourceLabel", "decisionRef"])

export function validateCount(value: unknown): value is CountDTO {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  return v.kind === "COUNT" && typeof v.value === "number" && Number.isSafeInteger(v.value) && v.value >= 0
}

export function validatePercent(value: unknown): value is PercentDTO {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  return v.kind === "PERCENT" && typeof v.basisPoints === "number"
    && Number.isInteger(v.basisPoints) && v.basisPoints >= 0 && v.basisPoints <= 10000
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
}

function validateAssumption(value: unknown, path: string, issues: ValidationIssue[]): PolicyAssumption | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    issues.push({ code: "INVALID_ASSUMPTIONS", path, message: "Asumsi harus objek." })
    return null
  }
  const a = value as Record<string, unknown>
  if (Object.keys(a).some((k) => !ASSUMPTION_KEYS.has(k))) {
    issues.push({ code: "INVALID_ASSUMPTIONS", path, message: "Field asumsi tidak dikenal." })
  }
  for (const key of ["id", "version", "sourceLabel", "decisionRef"]) {
    if (!nonEmpty(a[key])) issues.push({ code: "INVALID_ASSUMPTIONS", path: `${path}.${key}`, message: `${key} wajib non-kosong.` })
  }
  if (typeof a.value !== "string" && typeof a.value !== "boolean"
    && !(typeof a.value === "number" && Number.isFinite(a.value))) {
    issues.push({ code: "INVALID_ASSUMPTIONS", path: `${path}.value`, message: "Nilai asumsi harus primitive finite." })
  }
  if (issues.some((i) => i.path.startsWith(path))) return null
  return {
    id: (a.id as string).trim(), version: (a.version as string).trim(), value: a.value as string | number | boolean,
    sourceLabel: (a.sourceLabel as string).trim(), decisionRef: (a.decisionRef as string).trim(),
  }
}

/** Strict event schema. Returns a fresh normalized DTO; unknown keys never enter identity/serialization. */
export function validateContractEvent(value: unknown): { ok: true; event: ContractEvent } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: [{ code: "INVALID_EVENT", path: "$", message: "Event harus objek." }] }
  }
  const v = value as Record<string, unknown>
  if (Object.keys(v).some((k) => !EVENT_KEYS.has(k))) issues.push({ code: "UNKNOWN_FIELD", path: "$", message: "Field event tidak dikenal." })
  for (const key of ["eventId", "sourceLabel", "sourceRef", "clubId", "seasonId", "effectiveDate"]) {
    if (!nonEmpty(v[key])) issues.push({ code: "REQUIRED_STRING", path: key, message: `${key} wajib string non-kosong.` })
  }
  if (typeof v.sourceKind !== "string" || !SOURCE.has(v.sourceKind as SourceKind)) issues.push({ code: "INVALID_SOURCE_KIND", path: "sourceKind", message: "Sumber tidak dikenal." })
  if (typeof v.cashClass !== "string" || !CASH.has(v.cashClass as CashClass)) issues.push({ code: "INVALID_CASH_CLASS", path: "cashClass", message: "Klasifikasi kas tidak dikenal." })
  if (typeof v.flowKind !== "string" || !FLOW.has(v.flowKind as FlowKind)) issues.push({ code: "INVALID_FLOW_KIND", path: "flowKind", message: "Arah kas tidak dikenal." })
  for (const key of ["revenue", "scrNumerator", "scrDenominator"]) {
    if (typeof v[key] !== "boolean") issues.push({ code: "INVALID_BOOLEAN", path: key, message: `${key} wajib boolean.` })
  }
  let amount: MoneyDTO | null = null
  try { amount = parseMoney(v.amount) } catch { issues.push({ code: "INVALID_MONEY", path: "amount", message: "MoneyDTO tidak valid." }) }
  if (amount && v.flowKind !== "NON_CASH" && BigInt(amount.amountMinor) % BigInt(100) !== BigInt(0)) {
    issues.push({ code: "CASH_FRACTION_REJECTED", path: "amount", message: "Kas wajib rupiah bulat pada policy w07-money-calendar-v1." })
  }
  if (v.cashClass === "FINANCING" && (v.revenue === true || v.scrDenominator === true)) {
    issues.push({ code: "FINANCING_NOT_REVENUE", path: "cashClass", message: "Pendanaan/equity bukan revenue atau denominator SCR." })
  }
  try { parseLocalDate(String(v.effectiveDate)) } catch { issues.push({ code: "INVALID_DATE", path: "effectiveDate", message: "Tanggal efektif tidak valid." }) }
  if (v.supersedes !== undefined && !nonEmpty(v.supersedes)) issues.push({ code: "INVALID_SUPERSEDES", path: "supersedes", message: "supersedes wajib identitas non-kosong." })
  const assumptions: PolicyAssumption[] = []
  if (!Array.isArray(v.assumptions)) {
    issues.push({ code: "INVALID_ASSUMPTIONS", path: "assumptions", message: "Asumsi wajib array." })
  } else {
    v.assumptions.forEach((a, i) => {
      const parsed = validateAssumption(a, `assumptions[${i}]`, issues)
      if (parsed) assumptions.push(parsed)
    })
  }
  if (issues.length || !amount) return { ok: false, issues }
  return {
    ok: true,
    event: {
      eventId: (v.eventId as string).trim(), sourceKind: v.sourceKind as SourceKind,
      sourceLabel: (v.sourceLabel as string).trim(), sourceRef: (v.sourceRef as string).trim(), clubId: (v.clubId as string).trim(),
      seasonId: (v.seasonId as string).trim(), effectiveDate: v.effectiveDate as string,
      cashClass: v.cashClass as CashClass, flowKind: v.flowKind as FlowKind,
      amount, revenue: v.revenue as boolean, scrNumerator: v.scrNumerator as boolean,
      scrDenominator: v.scrDenominator as boolean, assumptions,
      ...(v.supersedes === undefined ? {} : { supersedes: (v.supersedes as string).trim() }),
    },
  }
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>
    return Object.keys(source).sort().reduce<Record<string, unknown>>((out, key) => {
      out[key] = canonicalize(source[key])
      return out
    }, {})
  }
  return value
}

/** Validated canonical bytes: recursive object-key order; every array (including assumptions) preserves order. */
export function canonicalEventBytes(input: unknown): Uint8Array {
  const raw = input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const candidate = Object.fromEntries([...EVENT_KEYS].filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]]))
  const validated = validateContractEvent(candidate)
  if (!validated.ok) throw new Error(`INVALID_EVENT:${validated.issues.map((i) => i.code).join(",")}`)
  return new TextEncoder().encode(JSON.stringify(canonicalize(validated.event)))
}

export function eventFingerprint(input: unknown): string {
  return createHash("sha256").update(canonicalEventBytes(input)).digest("hex")
}

export function validateInstallmentIdentity(events: unknown[]): ValidationIssue[] {
  const byId = new Map<string, ContractEvent>()
  const issues: ValidationIssue[] = []
  events.forEach((raw, index) => {
    const validated = validateContractEvent(raw)
    if (!validated.ok) {
      issues.push({ code: "INVALID_EVENT", path: `events[${index}]`,
        message: validated.issues.map((i) => i.code).join(",") })
      return
    }
    const event = validated.event
    const previous = byId.get(event.eventId)
    if (!previous) { byId.set(event.eventId, event); return }
    const same = eventFingerprint(previous) === eventFingerprint(event)
    issues.push({ code: same ? "DUPLICATE_EVENT_IDENTITY" : "CONFLICTING_REPLAY",
      path: `eventId:${event.eventId}`, message: same ? "Identitas event duplikat." : "Identitas sama dengan payload berbeda." })
  })
  return issues
}

const ZERO: MoneyDTO = { amountMinor: "0", currency: "IDR", scale: 2 }

export interface CashSummary {
  opening: MoneyDTO
  operatingInflow: MoneyDTO
  investingInflow: MoneyDTO
  financingInflow: MoneyDTO
  totalInflow: MoneyDTO
  outflow: MoneyDTO
  closing: MoneyDTO
  revenue: MoneyDTO
  scrNumerator: MoneyDTO
  scrDenominator: MoneyDTO
}

export function aggregateCash(events: ContractEvent[], openingInput: MoneyDTO): CashSummary {
  const opening = parseMoney(openingInput)
  let operating = ZERO, investing = ZERO, financing = ZERO, outflow = ZERO
  let revenue = ZERO, numerator = ZERO, denominator = ZERO
  for (const event of events) {
    const amount = parseMoney(event.amount)
    if (event.revenue) revenue = addMoney(revenue, amount)
    if (event.scrNumerator) numerator = addMoney(numerator, amount)
    if (event.scrDenominator) denominator = addMoney(denominator, amount)
    if (event.flowKind === "NON_CASH") continue
    if (event.flowKind === "CASH_OUT") { outflow = addMoney(outflow, amount); continue }
    if (event.cashClass === "OPERATING") operating = addMoney(operating, amount)
    else if (event.cashClass === "INVESTING") investing = addMoney(investing, amount)
    else financing = addMoney(financing, amount)
  }
  const totalInflow = addMoney(addMoney(operating, investing), financing)
  const closing = subtractMoney(addMoney(opening, totalInflow), outflow)
  return { opening, operatingInflow: operating, investingInflow: investing, financingInflow: financing,
    totalInflow, outflow, closing, revenue, scrNumerator: numerator, scrDenominator: denominator }
}

export type W07Role = "OWN" | "CEO" | "FIN" | "SPO" | "COA" | "SEC"
const ROLES = new Set<W07Role>(["OWN", "CEO", "FIN", "SPO", "COA", "SEC"])

function codedError(code: string, message: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string }
  error.code = code
  return error
}

/** Fresh explicit nested projection. Restricted roles never receive amount or policy values. */
export function serializeForRole(input: unknown, role: W07Role): Record<string, unknown> {
  if (!ROLES.has(role)) throw codedError("UNSUPPORTED_ROLE", "Role tidak didukung")
  const raw = input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const candidate: Record<string, unknown> = {}
  for (const key of EVENT_KEYS) {
    if (key === "assumptions" || raw[key] === undefined) continue
    candidate[key] = raw[key]
  }
  // Assumptions are validated strictly; redaction happens only after a valid canonical DTO.
  candidate.assumptions = raw.assumptions
  const validated = validateContractEvent(candidate)
  if (!validated.ok) throw codedError(validated.issues[0]?.code ?? "INVALID_EVENT", validated.issues[0]?.message ?? "Event tidak valid")
  const event = validated.event
  const out: Record<string, unknown> = {
    eventId: event.eventId, sourceKind: event.sourceKind, sourceLabel: event.sourceLabel,
    sourceRef: event.sourceRef, clubId: event.clubId, seasonId: event.seasonId,
    effectiveDate: event.effectiveDate, cashClass: event.cashClass, flowKind: event.flowKind,
    revenue: event.revenue, scrNumerator: event.scrNumerator, scrDenominator: event.scrDenominator,
    assumptions: event.assumptions.map((a) => role === "OWN" || role === "CEO" || role === "FIN"
      ? { id: a.id, version: a.version, value: a.value, sourceLabel: a.sourceLabel, decisionRef: a.decisionRef }
      : { id: a.id, version: a.version, sourceLabel: a.sourceLabel, decisionRef: a.decisionRef }),
  }
  if (role === "OWN" || role === "CEO" || role === "FIN") out.amount = parseMoney(event.amount)
  if (event.supersedes !== undefined) out.supersedes = event.supersedes
  return out
}
