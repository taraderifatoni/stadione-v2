/** Pure guards for authoritative refund state. No network, no DB, no settlement writes. */

export type RefundPreflight = {
  ok?: boolean; reason?: string; invoice?: string | null; amount?: number; online?: boolean
}

export function preflightDecision(preflight: RefundPreflight | null | undefined): { ok: boolean; reason: string } {
  if (!preflight || typeof preflight !== "object") {
    return { ok: false, reason: "preflight_unavailable" }
  }
  if (preflight.ok !== true) {
    return { ok: false, reason: typeof preflight.reason === "string" ? preflight.reason : "preflight_unavailable" }
  }
  if (typeof preflight.online !== "boolean") {
    return { ok: false, reason: "malformed_preflight_online" }
  }
  if (typeof preflight.amount !== "number" || !Number.isFinite(preflight.amount) || preflight.amount <= 0) {
    return { ok: false, reason: "malformed_preflight_amount" }
  }
  if (preflight.online && (typeof preflight.invoice !== "string" || preflight.invoice.length === 0)) {
    return { ok: false, reason: "malformed_preflight_invoice" }
  }
  if (preflight.invoice !== null && preflight.invoice !== undefined && typeof preflight.invoice !== "string") {
    return { ok: false, reason: "malformed_preflight_invoice" }
  }
  return { ok: true, reason: typeof preflight.reason === "string" ? preflight.reason : "eligible" }
}

/** Explicit acknowledgement contract for finalize RPCs. No success without a validated result. */
export function finalizeAcknowledgement(
  result: { data?: unknown; error?: unknown } | null | undefined,
  requireRefundId: boolean
): { ok: boolean; reason: string; refundId: string | null; duplicate: boolean } {
  const fail = (reason: string) => ({ ok: false, reason, refundId: null, duplicate: false })
  if (!result || typeof result !== "object") return fail("missing_finalize_result")
  if (result.error) return fail("finalize_error")
  const d = result.data
  if (!d || typeof d !== "object" || Array.isArray(d)) return fail("malformed_finalize_result")
  const data = d as Record<string, unknown>
  if (data.ok !== true) return fail("finalize_not_ok")
  if (typeof data.duplicate !== "boolean") return fail("malformed_finalize_duplicate")
  const id = data.refund_id
  if (id !== undefined && id !== null && typeof id !== "string") return fail("malformed_finalize_identity")
  if (requireRefundId && (typeof id !== "string" || id.length === 0)) return fail("missing_finalize_identity")
  return { ok: true, reason: "finalize_acknowledged",
    refundId: typeof id === "string" && id.length > 0 ? id : null,
    duplicate: data.duplicate }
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
  // A PROVIDED correlation field must be well typed. The no-live adapter omits these fields;
  // absence is an explicit "not supplied" contract, never a claim that correlation was checked.
  if (p.amount !== undefined && p.amount !== null) {
    if (typeof p.amount !== "number" || !Number.isFinite(p.amount)) {
      return { verdict: "reject", reason: "malformed_provider_amount" }
    }
    if (p.amount !== args.expectedAmount) {
      return { verdict: "reject", reason: "provider_amount_conflict" }
    }
  }
  if (p.invoice_number !== undefined && p.invoice_number !== null) {
    if (typeof p.invoice_number !== "string" || p.invoice_number.length === 0) {
      return { verdict: "reject", reason: "malformed_provider_invoice" }
    }
    if (args.expectedInvoice && p.invoice_number !== args.expectedInvoice) {
      return { verdict: "reject", reason: "provider_invoice_conflict" }
    }
  }
  if (args.storedInvoice && args.expectedInvoice && args.storedInvoice !== args.expectedInvoice) {
    return { verdict: "reject", reason: "attempt_invoice_conflict" }
  }
  if (status === "FAILED") return { verdict: "failed", reason: "provider_failed" }
  if (status === "SUCCESS") return { verdict: "settle", reason: "provider_success" }
  return { verdict: "pending", reason: "provider_pending" }
}
