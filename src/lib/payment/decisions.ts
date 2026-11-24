/**
 * W01 pure payment decision logic. No I/O, no secrets. Every branch is covered by
 * route-shaped fixtures in tests/juara/payment-route.test.ts.
 */

export type CanonicalRef = { type: "booking" | "membership"; id: string }

/** Exactly one typed reference; conflicting IDs are rejected, never silently chosen. */
export function canonicalReference(body: {
  bookingId?: string
  referenceId?: string
  referenceType?: string
}): CanonicalRef {
  const hasBooking = typeof body.bookingId === "string" && body.bookingId.length > 0
  const hasReference = typeof body.referenceId === "string" && body.referenceId.length > 0
  if (hasBooking && hasReference) {
    throw new Error("Konflik referensi: bookingId dan referenceId tidak boleh bersamaan")
  }
  if (hasBooking) return { type: "booking", id: body.bookingId as string }
  if (!hasReference) throw new Error("Referensi pembayaran wajib")
  if (body.referenceType === "membership") return { type: "membership", id: body.referenceId as string }
  if (body.referenceType === "booking") return { type: "booking", id: body.referenceId as string }
  throw new Error("Jenis referensi tidak dikenal")
}

// Explicit transition graph, mirrored in migration 20260730000012 process_doku_notification.
const ALLOWED: Record<string, Set<string>> = {
  pending: new Set(["paid", "failed"]),
  paid: new Set(["refunded"]),
  failed: new Set(["paid"]),
  refunded: new Set(), // terminal
}

/**
 * DOKU Checkout official guidance: ignore FAILED (customer may retry with another
 * method). Terminal paid/refunded never regress to a backward state.
 * Returns null when the event must be acknowledged without mutation.
 */
export function nextPaymentStatus(
  current: string,
  providerStatus: string,
  method: "CHECKOUT" = "CHECKOUT"
): string | null {
  if (method === "CHECKOUT" && providerStatus === "FAILED") return null
  const mapped: Record<string, string> = {
    SUCCESS: "paid", PENDING: "pending", REDIRECT: "pending",
    REFUNDED: "refunded", EXPIRED: "failed", TIMEOUT: "failed", FAILED: "failed",
  }
  const next = mapped[providerStatus]
  if (!next) return null
  if (!ALLOWED[current]?.has(next)) return null
  return next
}

/** Invoice + amount + currency + tenant/reference must all correlate before mutation. */
export function validateCorrelation(
  payment: {
    doku_invoice_id: string | null
    amount: number | string
    venue_id: string
    reference_type: string
    reference_id: string
  },
  event: {
    invoice: string
    amount: number | string
    currency: string
    venue_id?: string
    reference_type?: string
    reference_id?: string
  }
): { ok: true } | { ok: false; reason: string } {
  if (payment.doku_invoice_id !== event.invoice) return { ok: false, reason: "invoice mismatch" }
  if (Number(payment.amount) !== Number(event.amount)) return { ok: false, reason: "amount mismatch" }
  if (event.currency.toUpperCase() !== "IDR") return { ok: false, reason: "currency mismatch" }
  if (event.venue_id && event.venue_id !== payment.venue_id) return { ok: false, reason: "venue mismatch" }
  if (event.reference_type && event.reference_type !== payment.reference_type) {
    return { ok: false, reason: "reference_type mismatch" }
  }
  if (event.reference_id && event.reference_id !== payment.reference_id) {
    return { ok: false, reason: "reference_id mismatch" }
  }
  return { ok: true }
}

/** Refund is settled ONLY on provider SUCCESS; PROCESSING/PENDING stays pending. */
export function classifyRefundResult(
  result: { status?: string } | null,
  threw: boolean
): "settled" | "pending" | "failed" {
  if (threw || !result) return "failed"
  const s = (result.status || "").toUpperCase()
  if (s === "SUCCESS") return "settled"
  if (s === "PROCESSING" || s === "PENDING") return "pending"
  return "failed"
}

/** One DOKU invoice resolves to exactly one POS transaction via the invoices table. */
export function posTransactionForInvoice(
  invoices: { invoice_number: string; pos_transaction_id: string }[],
  invoice: string
): string | null {
  const matches = invoices.filter((i) => i.invoice_number === invoice)
  if (matches.length !== 1) return null
  return matches[0].pos_transaction_id
}
