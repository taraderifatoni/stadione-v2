import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"
import { reconcilePayment, type PendingPayment } from "@/lib/payment/reconcile"
import { checkDokuStatus } from "@/lib/doku/client"

/**
 * GET /api/payment/status?bookingId= | ?memberId=  (owner only)
 * Returns state; if the payment is still pending it asks DOKU directly and applies the same effects as the
 * webhook (covers a lost/late webhook and a missing per-bank Notification URL).
 */
export async function GET(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const bookingId = request.nextUrl.searchParams.get("bookingId")
  const memberId = request.nextUrl.searchParams.get("memberId")
  const refType = bookingId ? "booking" : memberId ? "membership" : null
  const refId = bookingId || memberId
  if (!refType || !refId) return NextResponse.json({ error: "bookingId atau memberId wajib" }, { status: 400 })

  const admin = createAdminClient()
  const table = refType === "booking" ? "bookings" : "members"
  const { data: target } = await admin.from(table).select("id, user_id, status").eq("id", refId).maybeSingle()
  if (!target || target.user_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const { data: payment } = await admin.from("payment_records")
    .select("id, user_id, reference_type, reference_id, amount, status, doku_invoice_id")
    .eq("reference_type", refType).eq("reference_id", refId).order("created_at", { ascending: false }).limit(1).maybeSingle()

  let paymentStatus: string = payment?.status || "none"
  if (payment && payment.status === "pending") {
    const result = await reconcilePayment(admin, payment as PendingPayment, checkDokuStatus)
    if (result === "paid") paymentStatus = "paid"
    else if (result === "failed") paymentStatus = "failed"
  }

  const { data: fresh } = await admin.from(table).select("status").eq("id", refId).maybeSingle()
  const key = refType === "booking" ? "bookingStatus" : "memberStatus"
  return NextResponse.json({ [key]: fresh?.status ?? target.status, paymentStatus, invoice: payment?.doku_invoice_id || null })
}
