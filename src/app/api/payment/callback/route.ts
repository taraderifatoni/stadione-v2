import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { validateDokuNotification } from "@/lib/doku/client"
import { merchCallback } from "@/lib/merch/payments"
import { membershipEndDate } from "@/lib/membership-dates"

const LEGACY_TARGETS = () => {
  const paths = new Set<string>(["/api/payment/callback", "/payments/notifications"])
  if (process.env.DOKU_CALLBACK_PATH) paths.add(process.env.DOKU_CALLBACK_PATH)
  return [...paths]
}

const STATUS_MAP: Record<string, "paid" | "pending" | "failed" | "expired" | "refunded"> = {
  SUCCESS: "paid",
  PENDING: "pending",
  FAILED: "failed",
  EXPIRED: "expired",
  REFUNDED: "refunded",
  TIMEOUT: "failed",
  REDIRECT: "pending",
}

export async function POST(request: NextRequest) {
  const raw = await request.text()

  // 1) Signature must validate over the exact raw body before ANY side effect.
  //    Never trust unsigned notifications, even for unknown invoices.
  const signed = await validateDokuNotification(
    Object.fromEntries(request.headers.entries()),
    raw,
    LEGACY_TARGETS(),
  )
  if (!signed) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  let payload: any
  try { payload = JSON.parse(raw) } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const invoiceNumber = payload?.order?.invoice_number
  if (typeof invoiceNumber !== "string" || !invoiceNumber) {
    return NextResponse.json({ error: "Missing invoice" }, { status: 400 })
  }

  // 2) Stadione Merch invoices are isolated from legacy booking/POS side effects.
  if (invoiceNumber.startsWith("SM-")) {
    try {
      return await merchCallback(request, raw)
    } catch {
      return NextResponse.json({ error: "Merch reconcile failed" }, { status: 503 })
    }
  }

  // 3) Legacy notification validation (currency, amount, status)
  const currency = payload.order?.currency
  if (currency !== "IDR") {
    return NextResponse.json({ error: "Unsupported currency" }, { status: 400 })
  }
  const declaredAmount = Number(payload.order?.amount)
  if (!Number.isFinite(declaredAmount) || !Number.isSafeInteger(declaredAmount) || declaredAmount <= 0) {
    return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
  }
  const status = String(payload.transaction?.status || "")
  const ourStatus = STATUS_MAP[status]
  if (!ourStatus) {
    return NextResponse.json({ error: "Unknown status" }, { status: 400 })
  }
  const channel = payload.channel?.id || ""
  const paymentDate = payload.transaction?.date
  const virtualAccountNumber = payload.virtual_account_info?.virtual_account_number

  const supabase = createAdminClient()

  // Match the exact invoice only. No fallback to "all pending".
  const { data: payment, error: pe } = await supabase.from("payment_records")
    .select("*").eq("doku_invoice_id", invoiceNumber).maybeSingle()
  if (pe) return NextResponse.json({ error: "Database error" }, { status: 503 })
  if (!payment) return NextResponse.json({ error: "Payment record not found" }, { status: 404 })

  const expectedAmount = Number(payment.amount)
  if (!Number.isSafeInteger(Math.trunc(expectedAmount)) || Math.trunc(expectedAmount) !== declaredAmount) {
    return NextResponse.json({ error: "Amount mismatch" }, { status: 409 })
  }

  // Never downgrade a settled payment or re-apply effects idempotently.
  const current = String(payment.status || "pending")
  if (current === ourStatus) {
    return NextResponse.json({ success: true, invoice: invoiceNumber, status, idempotent: true })
  }
  if (current === "paid" && ourStatus !== "refunded") {
    return NextResponse.json({ success: true, invoice: invoiceNumber, status, ignored: true })
  }
  if (current !== "pending" && ourStatus === "pending") {
    return NextResponse.json({ success: true, invoice: invoiceNumber, status, ignored: true })
  }

  const { data: updated, error: ue } = await supabase.from("payment_records").update({
    status: ourStatus,
    doku_callback_raw: payload,
    paid_at: ourStatus === "paid" ? (paymentDate || new Date().toISOString()) : payment.paid_at,
  }).eq("id", payment.id).eq("status", current).select("id").maybeSingle()
  if (ue) return NextResponse.json({ error: "Update failed" }, { status: 503 })
  if (!updated) {
    // Concurrent notification already changed the row; acknowledge idempotently.
    return NextResponse.json({ success: true, invoice: invoiceNumber, status, concurrent: true })
  }

  // Isolated effects: only the reference type recorded on this payment.
  if (ourStatus === "paid" && payment.reference_type === "booking") {
    const { data: bk } = await supabase.from("bookings").update({
      status: "confirmed",
      updated_at: new Date().toISOString(),
    }).eq("id", payment.reference_id).eq("status", "pending").select("promo_id").maybeSingle()
    if (bk?.promo_id) {
      const { data: promo } = await supabase.from("promos").select("current_usage").eq("id", bk.promo_id).maybeSingle()
      if (promo) await supabase.from("promos").update({ current_usage: (promo.current_usage || 0) + 1 }).eq("id", bk.promo_id)
    }
  }
  if ((ourStatus === "failed" || ourStatus === "expired") && payment.reference_type === "booking") {
    // free the slot held by an unpaid booking
    await supabase.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", payment.reference_id).eq("status", "pending")
  }
  if (ourStatus === "paid" && payment.reference_type === "enrollment") {
    await supabase.from("enrollments").update({ status: "active", payment_status: "paid" })
      .eq("id", payment.reference_id).eq("status", "unpaid")
  }
  if (payment.reference_type === "membership") {
    if (ourStatus === "paid") {
      // Activate only a membership that is still waiting for this payment; dates run from the payment day
      const { data: m } = await supabase.from("members").select("plan_id, status").eq("id", payment.reference_id).maybeSingle()
      if (m && (m.status === "pending" || m.status === "cancelled" || m.status === "expired")) {
        const { data: plan } = await supabase.from("membership_plans").select("billing_cycle").eq("id", m.plan_id).maybeSingle()
        const today = new Date().toISOString().slice(0, 10)
        await supabase.from("members").update({
          status: "active", start_date: today, end_date: membershipEndDate(today, plan?.billing_cycle),
        }).eq("id", payment.reference_id)
      }
    } else if (ourStatus === "failed" || ourStatus === "expired") {
      await supabase.from("members").update({ status: "cancelled" }).eq("id", payment.reference_id).eq("status", "pending")
    }
  }

  // POS: invoice-scoped update only (payment_details->>invoice === invoiceNumber).
  if (["paid", "failed", "expired"].includes(ourStatus)) {
    const { data: posTxns } = await supabase.from("pos_transactions")
      .select("id,payment_details")
      .eq("payment_method", "doku")
      .eq("status", "pending")
      .or(`payment_details->>invoice.eq.${invoiceNumber}${payment.reference_type === "booking" ? `,booking_id.eq.${payment.reference_id}` : ""}`)
    for (const txn of posTxns || []) {
      await supabase.from("pos_transactions").update({
        status: ourStatus === "paid" ? "completed" : "failed",
        payment_details: {
          ...(txn.payment_details || {}),
          invoice: invoiceNumber,
          doku_status: status,
          doku_channel: channel,
          doku_va: virtualAccountNumber,
          doku_paid_at: paymentDate,
        },
      }).eq("id", txn.id).eq("status", "pending")
    }
  }

  // Notify only on the first successful transition of this payment.
  if (ourStatus === "paid" && payment.user_id) {
    await supabase.from("notifications").insert({
      user_id: payment.user_id,
      type: "payment",
      title: "Pembayaran Berhasil",
      body: `Pembayaran Rp ${declaredAmount.toLocaleString("id-ID")} via ${channel} berhasil.`,
      is_read: false,
    })
  }

  return NextResponse.json({ success: true, invoice: invoiceNumber, status })
}
