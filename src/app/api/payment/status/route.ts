import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { checkDokuStatus } from "@/lib/doku/client"
import { getRequestUser } from "@/lib/booking/server-booking"

/**
 * GET /api/payment/status?bookingId=  (owner only)
 * Returns booking + payment state. If still pending, asks DOKU directly and reconciles
 * (covers a lost/late webhook, and local sandbox where DOKU cannot reach the webhook).
 */
export async function GET(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const bookingId = request.nextUrl.searchParams.get("bookingId")
  if (!bookingId) return NextResponse.json({ error: "bookingId wajib" }, { status: 400 })

  const admin = createAdminClient()
  const { data: booking } = await admin.from("bookings").select("id, user_id, status, final_price").eq("id", bookingId).maybeSingle()
  if (!booking || booking.user_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { data: payment } = await admin.from("payment_records").select("id, status, doku_invoice_id, amount")
    .eq("reference_type", "booking").eq("reference_id", bookingId).order("created_at", { ascending: false }).limit(1).maybeSingle()

  let paymentStatus = payment?.status || "none"
  let bookingStatus = booking.status

  if (payment && payment.status === "pending" && payment.doku_invoice_id) {
    try {
      const doku = await checkDokuStatus(payment.doku_invoice_id)
      if (doku.status === "SUCCESS" && doku.amount === Number(payment.amount)) {
        await admin.from("payment_records").update({ status: "paid", paid_at: doku.paymentDate || new Date().toISOString(), doku_callback_raw: doku.raw }).eq("id", payment.id)
        await admin.from("bookings").update({ status: "confirmed", updated_at: new Date().toISOString() }).eq("id", bookingId).eq("status", "pending")
        paymentStatus = "paid"; bookingStatus = "confirmed"
      } else if (doku.status === "EXPIRED" || doku.status === "FAILED") {
        await admin.from("payment_records").update({ status: "failed" }).eq("id", payment.id)
        await admin.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", bookingId).eq("status", "pending")
        paymentStatus = "failed"; bookingStatus = "cancelled"
      }
    } catch (e: any) {
      console.warn("[payment/status] DOKU check failed:", e?.message)
    }
  }

  return NextResponse.json({ bookingStatus, paymentStatus, invoice: payment?.doku_invoice_id || null })
}
