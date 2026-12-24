import type { SupabaseClient } from "@supabase/supabase-js"
import { checkDokuStatus } from "@/lib/doku/client"
import { confirmPaidBooking } from "@/lib/booking/server-booking"
import { membershipEndDate } from "@/lib/membership-dates"

export interface PendingPayment {
  id: string
  user_id: string
  reference_type: string
  reference_id: string
  amount: number | string
  status: string
  doku_invoice_id: string | null
}

export type ReconcileResult = "paid" | "failed" | "pending" | "mismatch" | "error" | "skipped"

/**
 * Pull-based twin of the DOKU webhook: asks DOKU (Check Status API) about one pending payment and applies the same
 * effects as the notification. Safe to run repeatedly and concurrently: the payment row only moves from
 * 'pending' (compare-and-set), booking/membership effects are guarded by status.
 */
export async function reconcilePayment(admin: SupabaseClient, payment: PendingPayment): Promise<ReconcileResult> {
  if (payment.status !== "pending" || !payment.doku_invoice_id) return "skipped"
  let doku
  try {
    doku = await checkDokuStatus(payment.doku_invoice_id)
  } catch (e) {
    console.warn("[reconcile] DOKU status check failed:", e instanceof Error ? e.message : e)
    return "error"
  }

  if (doku.status === "SUCCESS") {
    if (doku.amount !== Math.trunc(Number(payment.amount))) {
      console.error(`[reconcile] amount mismatch ${payment.doku_invoice_id}: doku=${doku.amount} db=${payment.amount}`)
      return "mismatch"
    }
    const { data: moved } = await admin.from("payment_records").update({
      status: "paid", paid_at: doku.paymentDate || new Date().toISOString(), doku_callback_raw: doku.raw,
    }).eq("id", payment.id).eq("status", "pending").select("id").maybeSingle()
    if (!moved) return "paid" // webhook (or another run) got there first; it applied the effects

    if (payment.reference_type === "booking") {
      await confirmPaidBooking(admin, payment.reference_id)
    } else if (payment.reference_type === "membership") {
      const { data: m } = await admin.from("members").select("plan_id, status").eq("id", payment.reference_id).maybeSingle()
      if (m && ["pending", "cancelled", "expired"].includes(m.status)) {
        const { data: plan } = await admin.from("membership_plans").select("billing_cycle").eq("id", m.plan_id).maybeSingle()
        const today = new Date().toISOString().slice(0, 10)
        await admin.from("members").update({
          status: "active", start_date: today, end_date: membershipEndDate(today, plan?.billing_cycle),
        }).eq("id", payment.reference_id)
      }
    }
    await admin.from("notifications").insert({
      user_id: payment.user_id, type: "payment", title: "Pembayaran Berhasil",
      body: `Pembayaran Rp ${Number(payment.amount).toLocaleString("id-ID")} berhasil.`, is_read: false,
    })
    return "paid"
  }

  // Checkout reports an unpaid, timed-out session as order.status ORDER_EXPIRED while transaction.status can stay PENDING
  if (doku.status === "EXPIRED" || doku.status === "FAILED" || doku.status === "TIMEOUT" || doku.orderStatus === "ORDER_EXPIRED") {
    const { data: moved } = await admin.from("payment_records")
      .update({ status: doku.status === "FAILED" || doku.status === "TIMEOUT" ? "failed" : "expired", doku_callback_raw: doku.raw })
      .eq("id", payment.id).eq("status", "pending").select("id").maybeSingle()
    if (moved) {
      if (payment.reference_type === "booking") {
        await admin.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() })
          .eq("id", payment.reference_id).eq("status", "pending")
      } else if (payment.reference_type === "membership") {
        await admin.from("members").update({ status: "cancelled" }).eq("id", payment.reference_id).eq("status", "pending")
      }
    }
    return "failed"
  }
  return "pending"
}
