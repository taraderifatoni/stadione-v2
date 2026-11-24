import { NextRequest, NextResponse } from "next/server"
import crypto from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"
import { extractDokuHeaders, verifyDokuNotification } from "@/lib/doku/notification"

/**
 * DOKU HTTP notification. Authenticity is verified BEFORE any state mutation.
 * Official source: https://developers.doku.com/get-started-with-doku-api/notification/best-practice
 */

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const headers = extractDokuHeaders(Object.fromEntries(request.headers.entries()))
  const secret = process.env.DOKU_SECRET_KEY || ""
  const target = process.env.DOKU_NOTIFICATION_PATH || "/payments/notifications"

  if (!headers || !verifyDokuNotification({ secret, target, rawBody, headers })) {
    return NextResponse.json({ error: "Invalid notification signature" }, { status: 401 })
  }

  let payload: any
  try { payload = JSON.parse(rawBody) } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const invoiceNumber = payload.order?.invoice_number
  const status = payload.transaction?.status || ""
  if (!invoiceNumber) return NextResponse.json({ error: "Missing invoice" }, { status: 400 })

  const supabase = createAdminClient()

  // Idempotent replay protection: one request_id processed once.
  const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex")
  const { error: eventError } = await supabase.from("doku_webhook_events").insert({
    request_id: headers.requestId,
    invoice_number: invoiceNumber,
    payload_hash: payloadHash,
  })
  if (eventError) {
    // Duplicate/replayed event: acknowledge without mutating state.
    return NextResponse.json({ success: true, duplicate: true, invoice: invoiceNumber })
  }

  const { data: payment } = await supabase.from("payment_records")
    .select("*").eq("doku_invoice_id", invoiceNumber).maybeSingle()

  const toStatus: Record<string, string> = {
    SUCCESS: "paid", PENDING: "pending", FAILED: "failed", EXPIRED: "expired",
    REFUNDED: "refunded", TIMEOUT: "failed", REDIRECT: "pending",
  }
  const ourStatus = toStatus[status] || "pending"

  if (payment) {
    await supabase.from("payment_records").update({
      status: ourStatus,
      doku_callback_raw: payload,
      paid_at: status === "SUCCESS" ? payload.transaction?.date || new Date().toISOString() : payment.paid_at,
    }).eq("id", payment.id)

    if (payment.reference_type === "booking" && status === "SUCCESS") {
      await supabase.from("bookings").update({
        status: "confirmed", updated_at: new Date().toISOString(),
      }).eq("id", payment.reference_id)

      // Scoped POS update: only the transaction tied to this payment reference.
      await supabase.from("pos_transactions").update({
        status: "completed",
        payment_details: {
          doku_status: status,
          doku_invoice_id: invoiceNumber,
          doku_channel: payload.channel?.id,
          doku_paid_at: payload.transaction?.date,
        },
      }).eq("payment_method", "doku").eq("reference_type", "booking")
        .eq("reference_id", payment.reference_id).eq("status", "pending")
    }
  }

  if (status === "SUCCESS" && payment?.user_id) {
    await supabase.from("notifications").insert({
      user_id: payment.user_id,
      type: "payment",
      title: "Pembayaran Berhasil",
      body: `Pembayaran Rp ${Number(payment.amount || 0).toLocaleString("id-ID")} berhasil.`,
      is_read: false,
    })
  }

  return NextResponse.json({ success: true, invoice: invoiceNumber, status })
}
