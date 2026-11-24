/** Deterministic STAGING-ONLY provider simulation. Never performs network I/O. */
import { appendFileSync } from "node:fs"
import type { DokuRefundResult } from "./refund"

export type StubScenario =
  | "pending" | "success" | "failure"
  | "refund_pending" | "refund_success" | "refund_failed"
  | "refund_lost" | "refund_lookup_unavailable" | "refund_lookup_malformed"
  | "refund_lookup_conflict" | "refund_explicit_failed"

const ALLOWED: StubScenario[] = [
  "pending", "success", "failure", "refund_pending", "refund_success", "refund_failed",
  "refund_lost", "refund_lookup_unavailable", "refund_lookup_malformed",
  "refund_lookup_conflict", "refund_explicit_failed",
]
function scenario(): StubScenario {
  const raw = process.env.PAYMENT_PROVIDER_STUB_SCENARIO || "pending"
  return ALLOWED.includes(raw as StubScenario) ? raw as StubScenario : "pending"
}
/** Stable per-invoice identity derived from the invoice string, not a global constant. */
function identity(invoice: string) {
  let h = 0
  for (const ch of invoice) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h).toString(36).slice(0, 8)
}
/** Owned staging ledger: records effective provider submissions/lookups when configured. */
function ledger(event: string, fields: Record<string, unknown>) {
  const path = process.env.PAYMENT_STUB_LEDGER
  if (!path) return
  try {
    appendFileSync(path, JSON.stringify({ event, at: new Date().toISOString(), scenario: scenario(), ...fields }) + "\n")
  } catch { /* staging diagnostics must never break the route */ }
}

export async function stagingCheckout(input: {
  amount: number; invoiceNumber: string; customerName?: string; customerEmail?: string
  itemName?: string; callbackUrl?: string
}): Promise<{ payment_url: string; invoice_number: string; session_id?: string; expired_date?: string }> {
  if (scenario() === "failure") throw new Error("STUB_CHECKOUT_FAILED")
  return {
    payment_url: `${process.env.PAYMENT_STUB_BASE_URL || "http://127.0.0.1:3199"}/stub/checkout/${encodeURIComponent(input.invoiceNumber)}`,
    invoice_number: input.invoiceNumber,
    session_id: `stub-${identity(input.invoiceNumber)}`,
  }
}

export async function stagingStatus(invoiceNumber: string) {
  const s = scenario()
  // Refund scenarios drive refund status too, so pending->success reconciliation can close.
  const status = (s === "success" || s === "refund_success") ? "SUCCESS"
    : (s === "failure" || s === "refund_failed") ? "FAILED" : "PENDING"
  const paymentOverride = process.env.PAYMENT_PROVIDER_STUB_PAYMENT_STATUS
  const finalStatus = paymentOverride === "SUCCESS" || paymentOverride === "FAILED" || paymentOverride === "PENDING"
    ? paymentOverride : status
  return {
    status: finalStatus,
    invoiceNumber,
    amount: 0, // stub-specific; callers must use the stored amount for business checks
    channel: "STUB", acquirer: "STUB", isFinal: s === "success", raw: { stub: true, id: identity(invoiceNumber) },
  }
}

export async function stagingRefund(input: {
  originalInvoiceNumber: string; amount: number; reason?: string
}): Promise<DokuRefundResult> {
  const s = scenario()
  const id = `STUB-REFUND-${identity(input.originalInvoiceNumber)}`
  ledger("refund_submit", { invoice: input.originalInvoiceNumber, amount: input.amount, refund_id: id })
  if (s === "refund_failed") throw new Error("STUB_REFUND_FAILED")
  if (s === "refund_lost") return { refund_id: null as unknown as string, status: "PROCESSING" }
  if (s === "refund_explicit_failed") return { refund_id: id, status: "FAILED" }
  return { refund_id: id, status: s === "refund_success" ? "SUCCESS" : "PROCESSING" }
}

/** Refund status is INDEPENDENT of payment status; never derived from PAYMENT_PROVIDER_STUB_PAYMENT_STATUS. */
export async function stagingRefundStatus(refundId: string, invoice: string): Promise<DokuRefundResult> {
  const s = scenario()
  const id = refundId || `STUB-REFUND-${identity(invoice)}`
  ledger("refund_lookup", { refund_id: refundId || null, invoice })
  if (s === "refund_failed" || s === "refund_lookup_unavailable") throw new Error("STUB_REFUND_LOOKUP_UNAVAILABLE")
  if (s === "refund_lookup_malformed") {
    return { refund_id: id, status: "UNEXPECTED" as DokuRefundResult["status"] }
  }
  if (s === "refund_lookup_conflict") return { refund_id: `STUB-CONFLICT-${identity(invoice)}`, status: "SUCCESS" }
  return { refund_id: id, status: s === "refund_success" ? "SUCCESS" : "PROCESSING" }
}
