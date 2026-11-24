/** Pure guards for authoritative refund state. No network, no DB, no settlement writes. */

export type RefundPreflight = {
  ok?: boolean; reason?: string; invoice?: string | null; amount?: number; online?: boolean
}

export function preflightDecision(preflight: RefundPreflight | null | undefined): { ok: boolean; reason: string } {
  if (!preflight || preflight.ok !== true) {
    return { ok: false, reason: preflight?.reason || "preflight_unavailable" }
  }
  return { ok: true, reason: preflight.reason || "eligible" }
}

export type LookupVerdict = "settle" | "pending" | "failed" | "unknown" | "reject"

export function lookupDecision(args: {
  storedId: string | null | undefined
  storedInvoice: string | null | undefined
  expectedInvoice: string | null | undefined
  expectedAmount: number
  polled: { status?: unknown; refund_id?: unknown; amount?: unknown; invoice_number?: unknown } | null
}): { verdict: LookupVerdict; reason: string } {
  const p = args.polled
  if (!p || typeof p !== "object" || typeof p.status !== "string") {
    return { verdict: "unknown", reason: "malformed_lookup" }
  }
  const status = p.status.toUpperCase()
  if (!["SUCCESS", "PROCESSING", "PENDING", "FAILED"].includes(status)) {
    return { verdict: "unknown", reason: "unsupported_lookup_status" }
  }
  if (p.refund_id !== undefined && p.refund_id !== null && typeof p.refund_id !== "string") {
    return { verdict: "unknown", reason: "malformed_lookup_identity" }
  }
  if (status === "SUCCESS" && (typeof p.refund_id !== "string" || p.refund_id.length === 0)) {
    return { verdict: "unknown", reason: "success_without_identity" }
  }
  if (typeof p.refund_id === "string" && p.refund_id.length > 0
      && typeof args.storedId === "string" && args.storedId.length > 0
      && p.refund_id !== args.storedId) {
    return { verdict: "reject", reason: "provider_identity_conflict" }
  }
  if (typeof p.amount === "number" && p.amount !== args.expectedAmount) {
    return { verdict: "reject", reason: "provider_amount_conflict" }
  }
  if (typeof p.invoice_number === "string" && p.invoice_number.length > 0
      && args.expectedInvoice && p.invoice_number !== args.expectedInvoice) {
    return { verdict: "reject", reason: "provider_invoice_conflict" }
  }
  if (args.storedInvoice && args.expectedInvoice && args.storedInvoice !== args.expectedInvoice) {
    return { verdict: "reject", reason: "attempt_invoice_conflict" }
  }
  if (status === "FAILED") return { verdict: "failed", reason: "provider_failed" }
  if (status === "SUCCESS") return { verdict: "settle", reason: "provider_success" }
  return { verdict: "pending", reason: "provider_pending" }
}
