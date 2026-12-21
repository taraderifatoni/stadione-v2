import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { DOKU_NOTIFICATION_PATH, validateDokuNotification } from "@/lib/doku/client"

/**
 * DOKU HTTP notification (webhook).
 * Security: signature is verified over the raw body BEFORE any DB access (fails closed).
 * Amount must match the stored payment record. Handler is idempotent: a paid record is never downgraded.
 */
const STATUS_MAP: Record<string, "paid" | "pending" | "failed" | "refunded"> = {
  SUCCESS: "paid", PENDING: "pending", REDIRECT: "pending",
  FAILED: "failed", EXPIRED: "failed", TIMEOUT: "failed", REFUNDED: "refunded",
}

export async function POST(request: NextRequest) {
  const raw = await request.text()
  const headers: Record<string, string> = {}
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v })

  const path = process.env.DOKU_NOTIFICATION_PATH || DOKU_NOTIFICATION_PATH
  if (!(await validateDokuNotification(headers, raw, path))) {
    console.warn("[DOKU Webhook] invalid signature rejected")
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  let payload: any
  try { payload = JSON.parse(raw) } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }

  const invoice: string | undefined = payload.order?.invoice_number
  const dokuStatus: string = payload.transaction?.status || ""
  if (!invoice) return NextResponse.json({ error: "Missing invoice" }, { status: 400 })
  const newStatus = STATUS_MAP[dokuStatus] || "pending"
  const channel = payload.channel?.id || ""
  const paidAt = payload.transaction?.date || new Date().toISOString()

  const admin = createAdminClient()
  const { data: payment } = await admin.from("payment_records").select("*").eq("doku_invoice_id", invoice).maybeSingle()
  if (!payment) {
    // Unknown invoice: acknowledge so DOKU does not retry forever, change nothing.
    console.warn(`[DOKU Webhook] unknown invoice ${invoice}`)
    return NextResponse.json({ success: true, ignored: true })
  }

  // Idempotency: never move a paid record backwards except to refunded
  if (payment.status === "paid" && newStatus !== "refunded") {
    return NextResponse.json({ success: true, invoice, status: "paid", duplicate: true })
  }

  // Amount integrity on success
  if (newStatus === "paid") {
    const dokuAmount = Number(payload.order?.amount)
    if (!Number.isFinite(dokuAmount) || dokuAmount !== Number(payment.amount)) {
      console.error(`[DOKU Webhook] amount mismatch ${invoice}: doku=${dokuAmount} db=${payment.amount}`)
      await admin.from("payment_records").update({ doku_callback_raw: payload }).eq("id", payment.id)
      return NextResponse.json({ error: "Amount mismatch" }, { status: 422 })
    }
  }

  await admin.from("payment_records").update({
    status: newStatus, doku_callback_raw: payload,
    paid_at: newStatus === "paid" ? paidAt : payment.paid_at,
  }).eq("id", payment.id)

  if (payment.reference_type === "booking") {
    if (newStatus === "paid") {
      const { data: bk } = await admin.from("bookings").update({ status: "confirmed", updated_at: new Date().toISOString() })
        .eq("id", payment.reference_id).in("status", ["pending"]).select("promo_id").maybeSingle()
      if (bk?.promo_id) {
        const { data: promo } = await admin.from("promos").select("current_usage").eq("id", bk.promo_id).maybeSingle()
        if (promo) await admin.from("promos").update({ current_usage: (promo.current_usage || 0) + 1 }).eq("id", bk.promo_id)
      }
    } else if (newStatus === "failed") {
      await admin.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", payment.reference_id).eq("status", "pending")
    }
    // POS: only the transaction tied to THIS booking
    if (newStatus === "paid" || newStatus === "failed") {
      await admin.from("pos_transactions").update({
        status: newStatus === "paid" ? "completed" : "failed",
        payment_details: { doku_status: dokuStatus, doku_channel: channel, doku_invoice: invoice, doku_paid_at: paidAt },
      }).eq("booking_id", payment.reference_id).eq("payment_method", "doku").eq("status", "pending")
    }
  } else if (payment.reference_type === "membership") {
    if (newStatus === "paid") await admin.from("members").update({ status: "active" }).eq("id", payment.reference_id)
  }

  if (newStatus === "paid" && payment.user_id) {
    await admin.from("notifications").insert({
      user_id: payment.user_id, type: "payment", title: "Pembayaran Berhasil",
      body: `Pembayaran Rp ${Number(payment.amount).toLocaleString("id-ID")} via ${channel} berhasil.`, is_read: false,
    })
  }

  return NextResponse.json({ success: true, invoice, status: newStatus })
}
