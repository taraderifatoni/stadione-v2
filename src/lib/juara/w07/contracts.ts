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

export function validateContractEvent(value: unknown): { ok: true; event: ContractEvent } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = []
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: [{ code: "INVALID_EVENT", path: "$", message: "Event harus objek." }] }
  }
  const v = value as Record<string, unknown>
  for (const key of ["eventId", "sourceLabel", "sourceRef", "clubId", "seasonId", "effectiveDate"]) {
    if (typeof v[key] !== "string" || !(v[key] as string).trim()) issues.push({ code: "REQUIRED_STRING", path: key, message: `${key} wajib string non-kosong.` })
  }
  if (typeof v.sourceKind !== "string" || !SOURCE.has(v.sourceKind as SourceKind)) issues.push({ code: "INVALID_SOURCE_KIND", path: "sourceKind", message: "Sumber tidak dikenal." })
  if (typeof v.cashClass !== "string" || !CASH.has(v.cashClass as CashClass)) issues.push({ code: "INVALID_CASH_CLASS", path: "cashClass", message: "Klasifikasi kas tidak dikenal." })
  if (typeof v.flowKind !== "string" || !FLOW.has(v.flowKind as FlowKind)) issues.push({ code: "INVALID_FLOW_KIND", path: "flowKind", message: "Arah kas tidak dikenal." })
  for (const key of ["revenue", "scrNumerator", "scrDenominator"]) {
    if (typeof v[key] !== "boolean") issues.push({ code: "INVALID_BOOLEAN", path: key, message: `${key} wajib boolean.` })
  }
  if (v.cashClass === "FINANCING" && (v.revenue === true || v.scrDenominator === true)) {
    issues.push({ code: "FINANCING_NOT_REVENUE", path: "cashClass", message: "Pendanaan/equity bukan revenue atau denominator SCR." })
  }
  if (v.supersedes !== undefined && (typeof v.supersedes !== "string" || !v.supersedes.trim())) {
    issues.push({ code: "INVALID_SUPERSEDES", path: "supersedes", message: "supersedes wajib identitas non-kosong." })
  }
  try { parseMoney(v.amount) } catch { issues.push({ code: "INVALID_MONEY", path: "amount", message: "MoneyDTO tidak valid." }) }
  try { parseLocalDate(String(v.effectiveDate)) } catch { issues.push({ code: "INVALID_DATE", path: "effectiveDate", message: "Tanggal efektif tidak valid." }) }
  if (!Array.isArray(v.assumptions) || !v.assumptions.every((a) => a && typeof a === "object"
    && typeof (a as any).id === "string" && typeof (a as any).version === "string"
    && typeof (a as any).sourceLabel === "string" && typeof (a as any).decisionRef === "string")) {
    issues.push({ code: "INVALID_ASSUMPTIONS", path: "assumptions", message: "Asumsi kebijakan wajib bertag sumber/keputusan." })
  }
  if (issues.length) return { ok: false, issues }
  return { ok: true, event: v as unknown as ContractEvent }
}

/** Canonical bytes used for replay identity; object keys and array order are deterministic. */
export function canonicalEventBytes(event: ContractEvent): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(event))
}

export function eventFingerprint(event: ContractEvent): string {
  return createHash("sha256").update(canonicalEventBytes(event)).digest("hex")
}

/** Duplicate identity is rejected even when payload matches; conflicting replay is a distinct error. */
export function validateInstallmentIdentity(events: ContractEvent[]): ValidationIssue[] {
  const byId = new Map<string, ContractEvent>()
  const issues: ValidationIssue[] = []
  for (const event of events) {
    const previous = byId.get(event.eventId)
    if (!previous) { byId.set(event.eventId, event); continue }
    const same = eventFingerprint(previous) === eventFingerprint(event)
    issues.push({ code: same ? "DUPLICATE_EVENT_IDENTITY" : "CONFLICTING_REPLAY",
      path: `eventId:${event.eventId}`, message: same ? "Identitas event duplikat." : "Identitas sama dengan payload berbeda." })
  }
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

/** Cash conservation is separate from revenue and SCR classification. */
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

/** Explicit DTO allowlist. Forbidden/unknown keys are absent, never null. */
export function serializeForRole(event: ContractEvent, role: W07Role): Record<string, unknown> {
  const allowed: Array<keyof ContractEvent> = [
    "eventId", "sourceKind", "sourceLabel", "sourceRef", "clubId", "seasonId",
    "effectiveDate", "cashClass", "flowKind", "revenue", "scrNumerator",
    "scrDenominator", "assumptions", "supersedes",
  ]
  if (role === "OWN" || role === "CEO" || role === "FIN") allowed.push("amount")
  const source = event as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of allowed) if (source[key] !== undefined) out[key] = source[key]
  return out
}
