import type { SupabaseClient } from "@supabase/supabase-js"
import { settleFailed, settlePaid, type PaymentRow } from "./apply.ts"

export type PendingPayment = PaymentRow

export type ReconcileResult = "paid" | "failed" | "pending" | "mismatch" | "error" | "skipped"

/** Minimal shape of DOKU's Check Status answer that we depend on (see checkDokuStatus). */
export interface DokuStatus {
  status: string
  orderStatus?: string
  amount: number
  paymentDate?: string
  channel?: string
  raw?: unknown
}

/**
 * Pull-based twin of the DOKU webhook: asks DOKU about one pending payment (checkStatus is injected so this can be
 * tested) and applies the same effects. Safe to run repeatedly and concurrently with the webhook.
 */
export async function reconcilePayment(
  admin: SupabaseClient,
  payment: PendingPayment,
  checkStatus: (invoice: string) => Promise<DokuStatus>
): Promise<ReconcileResult> {
  if (payment.status !== "pending" || !payment.doku_invoice_id) return "skipped"
  let doku: DokuStatus
  try {
    doku = await checkStatus(payment.doku_invoice_id)
  } catch (e) {
    console.warn("[reconcile] DOKU status check failed:", e instanceof Error ? e.message : e)
    return "error"
  }

  if (doku.status === "SUCCESS") {
    if (doku.amount !== Math.trunc(Number(payment.amount))) {
      console.error(`[reconcile] amount mismatch ${payment.doku_invoice_id}: doku=${doku.amount} db=${payment.amount}`)
      return "mismatch"
    }
    await settlePaid(admin, payment, { paidAt: doku.paymentDate, raw: doku.raw, channel: doku.channel })
    return "paid"
  }

  // Checkout reports an unpaid, timed-out session as order.status ORDER_EXPIRED while transaction.status can stay PENDING
  if (doku.status === "EXPIRED" || doku.status === "FAILED" || doku.status === "TIMEOUT" || doku.orderStatus === "ORDER_EXPIRED") {
    await settleFailed(admin, payment, doku.status === "FAILED" || doku.status === "TIMEOUT" ? "failed" : "expired", doku.raw)
    return "failed"
  }
  return "pending"
}
