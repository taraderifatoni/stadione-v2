/** Truthful POS shift aggregation. Client-side presentation only; never a settlement authority. */
export type PosTxn = {
  amount: number | string
  payment_method: string
  status?: string
  settlement_status?: string
  payment_details?: Record<string, unknown> | null
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export function isRefunded(t: PosTxn): boolean {
  return t.status === "refunded" || t.settlement_status === "refunded"
}

export function isSettled(t: PosTxn): boolean {
  if (isRefunded(t)) return false
  if (t.settlement_status === "settled") return true
  // Offline tenders have no provider settlement; a completed row is authoritative.
  if (t.payment_method === "cash" && t.status === "completed" && !t.settlement_status) return true
  return false
}

export function isPending(t: PosTxn): boolean {
  return t.settlement_status === "pending" || (t.status === "pending" && !t.settlement_status)
}

export function isFailed(t: PosTxn): boolean {
  return t.settlement_status === "failed" || t.status === "failed"
}

function sum(rows: PosTxn[]): number {
  return rows.reduce((s, t) => s + num(t.amount), 0)
}

function splitCash(t: PosTxn): number {
  const raw = t.payment_details?.split
  if (!Array.isArray(raw)) return 0
  return raw.reduce((s: number, row: any) =>
    s + (row?.method === "cash" ? num(row?.amount) : 0), 0)
}

export interface ShiftSummary {
  settledGross: number
  refundTotal: number
  net: number
  pendingTotal: number
  failedTotal: number
  cashIn: number
  settledCount: number
  refundedCount: number
  pendingCount: number
  failedCount: number
}

/** Gross = successfully settled money (including later-refunded); net subtracts confirmed refunds.
 *  Pending/failed money is reported separately and NEVER included in gross/net/cash. */
export function summarizeShift(txns: PosTxn[]): ShiftSummary {
  const refunded = txns.filter(isRefunded)
  const settled = txns.filter(isSettled)
  const pending = txns.filter(isPending)
  const failed = txns.filter(isFailed)
  const settledGross = sum(settled) + sum(refunded)
  const refundTotal = sum(refunded)
  const cashIn = settled
    .reduce((s, t) => s + (t.payment_method === "cash" ? num(t.amount) : 0) + splitCash(t), 0)
  return {
    settledGross,
    refundTotal,
    net: settledGross - refundTotal,
    pendingTotal: sum(pending),
    failedTotal: sum(failed),
    cashIn,
    settledCount: settled.length + refunded.length,
    refundedCount: refunded.length,
    pendingCount: pending.length,
    failedCount: failed.length,
  }
}

/** Walk-in online checkout is not wired to the server-prepared contract yet. Contain it explicitly. */
export const WALKIN_ALLOWED_METHODS = ["cash", "qris", "transfer", "debit", "split"] as const
export function walkinMethodAllowed(method: string): boolean {
  return (WALKIN_ALLOWED_METHODS as readonly string[]).includes(method)
}
