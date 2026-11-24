/**
 * Deterministic STAGING-ONLY provider simulation. Never calls the network.
 * Selected only when PAYMENT_PROVIDER_STUB=1; the shared deny guard stays active, so
 * any missed path still fails closed instead of reaching a live provider.
 */
import type { DokuRefundResult } from "./refund"

export type StubScenario = "pending" | "success" | "failure" | "refund_pending" | "refund_success" | "refund_failed"

const scenario = (): StubScenario => {
  const raw = process.env.PAYMENT_PROVIDER_STUB_SCENARIO || "pending"
  const allowed: StubScenario[] = ["pending", "success", "failure", "refund_pending", "refund_success", "refund_failed"]
  return allowed.includes(raw as StubScenario) ? raw as StubScenario : "pending"
}

export function stagingCheckout(input: { invoiceNumber: string; amount: number }) {
  const s = scenario()
  if (s === "failure") throw new Error("STUB_CHECKOUT_FAILED")
  return { payment_url: `http://127.0.0.1:3199/stub/checkout/${encodeURIComponent(input.invoiceNumber)}`,
    invoice_number: input.invoiceNumber, session_id: `stub-${input.invoiceNumber}`, expired_date: undefined }
}

export function stagingStatus(invoiceNumber: string) {
  const s = scenario()
  return { status: s === "success" ? "SUCCESS" : s === "failure" ? "FAILED" : "PENDING",
    invoiceNumber, amount: 0, channel: "STUB", acquirer: "STUB", isFinal: s === "success", raw: { stub: true } }
}

export function stagingRefund(): DokuRefundResult {
  const s = scenario()
  if (s === "refund_failed") throw new Error("STUB_REFUND_FAILED")
  return { refund_id: "STUB-REFUND-1", status: s === "refund_success" ? "SUCCESS" : "PROCESSING" }
}
