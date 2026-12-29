import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { validateDokuNotification } from "@/lib/doku/client"
import { merchCallback } from "@/lib/merch/payments"
import { settleFailed, settlePaid } from "@/lib/payment/apply"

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

async function handle(request: NextRequest) {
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
  // DOKU's VA/QRIS notifications carry no order.currency (all DOKU Checkout amounts are IDR);
  // reject only when a currency is present and is not IDR.
  const currency = payload.order?.currency
  if (currency !== undefined && currency !== null && currency !== "IDR") {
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

  // Bookings and memberships settle through the shared helpers (same code path as the pull-based reconciler):
  // compare-and-set on payment_records, so a webhook racing a status check applies effects exactly once.
  const sharedRef = payment.reference_type === "booking" || payment.reference_type === "membership"
  if (sharedRef && ourStatus === "paid") {
    const r = await settlePaid(supabase, payment, { paidAt: paymentDate, raw: payload, channel })
    if (r === "duplicate") return NextResponse.json({ success: true, invoice: invoiceNumber, status, concurrent: true })
  } else if (sharedRef && (ourStatus === "failed" || ourStatus === "expired")) {
    const moved = await settleFailed(supabase, payment, ourStatus, payload)
    if (!moved) return NextResponse.json({ success: true, invoice: invoiceNumber, status, concurrent: true })
  } else {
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
    let overQuota = false
    if (ourStatus === "paid" && payment.reference_type === "enrollment") {
      // Aktifkan lewat RPC: bila bayar masuk setelah tahanan habis dan kuota penuh, pendaftaran ditandai untuk refund manual.
      const { data: r } = await supabase.rpc("academy_confirm_paid", { p_enrollment: payment.reference_id })
      if (r === "over_quota") {
        overQuota = true
        console.error("[payment/callback] enrollment paid after quota full; manual refund needed", payment.reference_id)
        if (payment.user_id) await supabase.from("notifications").insert({
          user_id: payment.user_id, type: "payment", title: "Pembayaran diterima, tempat sudah penuh", is_read: false,
          body: "Pembayaranmu masuk setelah batas waktu dan kuota sudah penuh. Uangmu dikembalikan penuh oleh admin.",
        })
      }
    }
    if (ourStatus === "paid" && payment.user_id && !overQuota) {
      await supabase.from("notifications").insert({
        user_id: payment.user_id, type: "payment", title: "Pembayaran Berhasil", is_read: false,
        body: `Pembayaran Rp ${declaredAmount.toLocaleString("id-ID")} via ${channel} berhasil.`,
      })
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

  return NextResponse.json({ success: true, invoice: invoiceNumber, status })
}

// Records every notification attempt (accepted or rejected) so we can tell whether DOKU called us.
// Stores only time, path, format, status, reason and invoice id: never the body, signature or secrets.
export async function POST(request: NextRequest) {
  const probe = request.clone()
  const res = await handle(request)
  try {
    const h = probe.headers
    const format = h.get("x-signature") || h.get("x-partner-id") ? "snap" : h.get("signature") ? "non-snap" : "unknown"
    let invoice: string | null = null
    try {
      const body = JSON.parse(await probe.text())
      if (typeof body?.order?.invoice_number === "string") invoice = body.order.invoice_number.slice(0, 64)
    } catch {}
    let reason: string | null = null
    try {
      const out = await res.clone().json()
      reason = String(out?.error || (out?.idempotent ? "idempotent" : out?.ignored ? "ignored" : out?.concurrent ? "concurrent" : "ok")).slice(0, 120)
    } catch {}
    if (format === "snap" && res.status === 401) reason = "snap-format notification not supported (checkout uses non-SNAP)"
    await createAdminClient().from("payment_callback_log").insert({
      path: new URL(request.url).pathname,
      format,
      http_status: res.status,
      outcome: res.status < 300 ? "accepted" : "rejected",
      reason,
      invoice,
    })
  } catch {}
  return res
}
