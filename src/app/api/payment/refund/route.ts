import { createDokuRefund, type DokuRefundResult } from "@/lib/doku/refund"
import { supabasePaymentDb, type PaymentDb } from "@/lib/payment/adapter"
import { classifyRefundResult } from "@/lib/payment/decisions"

export interface RefundDeps {
  db: PaymentDb
  sessionUserId: () => Promise<string | null>
  venueRole: (userId: string, venueId: string) => Promise<string | null>
  providerRefund: (input: any) => Promise<DokuRefundResult>
  userEmailForBooking: (bookingId: string) => Promise<string>
}

function bad(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export function makeRefundPOST(deps: RefundDeps) {
  return async function POST(request: Request) {
    const user = await deps.sessionUserId()
    if (!user) return bad("Butuh sesi login", 401)

    const body = await request.json().catch(() => null) as {
      transactionId?: string; reason?: string
      customerBankCode?: string; customerBankAccount?: string; customerBankName?: string
    } | null
    if (!body?.transactionId) return bad("transactionId wajib", 400)

    const { data: txn } = await deps.db.posTransaction(body.transactionId)
    if (!txn) return bad("Transaksi tidak ditemukan", 404)
    const venueId = txn.shifts?.venue_id
    if (!venueId) return bad("Venue transaksi tidak ditemukan", 409)
    const role = await deps.venueRole(user, venueId)
    if (role !== "owner" && role !== "manager") return bad("Tidak berhak refund", 403)

    // Stable idempotency key: one settlement decision per POS transaction.
    const key = `REFUND-${body.transactionId}`
    const prior = await deps.db.refundAttempt(key)
    if (!prior.error && prior.data) {
      if (prior.data.status === "settled") {
        return Response.json({ success: true, duplicate: true, refund_id: prior.data.provider_refund_id })
      }
      if (prior.data.status === "pending") {
        return Response.json({ success: true, pending: true, refund_id: prior.data.provider_refund_id }, { status: 202 })
      }
    }

    const online = ["qris", "transfer", "debit", "doku"].includes(txn.payment_method)
    const { data: paymentRecord } = txn.reference_id
      ? await deps.db.paymentByReference(txn.reference_id)
      : { data: null }
    const invoice = paymentRecord?.doku_invoice_id
    if (online && !invoice) return bad("Invoice asal tidak ditemukan; refund tidak diproses", 409)

    const customerEmail = txn.booking_id ? await deps.userEmailForBooking(txn.booking_id) : ""
    const claim = await deps.db.insertRefundAttempt({
      idempotency_key: key, pos_transaction_id: body.transactionId, status: "pending",
    })
    if (claim.error) {
      // Concurrent claim won — report current state, never call provider twice.
      const now = await deps.db.refundAttempt(key)
      return now.data?.status === "settled"
        ? Response.json({ success: true, duplicate: true })
        : Response.json({ success: true, pending: true }, { status: 202 })
    }

    let result: DokuRefundResult | null = null
    let threw = false
    if (online) {
      try {
        result = await deps.providerRefund({
          originalInvoiceNumber: invoice,
          amount: Number(txn.amount),
          reason: body.reason || "Refund from POS",
          customerName: customerEmail.split("@")[0] || "Customer",
          customerEmail,
          ...(body.customerBankCode && body.customerBankAccount && body.customerBankName
            ? { bankCode: body.customerBankCode, bankAccountNumber: body.customerBankAccount,
                bankAccountName: body.customerBankName }
            : { deliveryChannel: "EMAIL" }),
        })
      } catch { threw = true }
    } else {
      result = { refund_id: "offline", status: "SUCCESS" }
    }

    const state = classifyRefundResult(result, threw)
    if (state === "failed") {
      await deps.db.updateRefundAttempt(key, { status: "failed", updated_at: new Date().toISOString() })
      return bad("Refund provider gagal; tidak ada perubahan status", 502)
    }
    if (state === "pending") {
      await deps.db.updateRefundAttempt(key, {
        status: "pending", provider_refund_id: result?.refund_id || null,
        updated_at: new Date().toISOString(),
      })
      return Response.json({ success: true, pending: true, refund_id: result?.refund_id }, { status: 202 })
    }

    // Settled only after provider SUCCESS. Recovery continues from the attempt row.
    const patched = await deps.db.updatePosTransaction(body.transactionId, {
      status: "refunded",
      payment_details: { ...(txn.payment_details || {}), refund_reason: body.reason,
        refund_at: new Date().toISOString(), refund_id: result?.refund_id || null },
    })
    if (patched.error) {
      // Leave attempt 'pending'; retry will reconcile without a second provider call.
      return bad("Gagal memperbarui transaksi; refund akan diretry", 503)
    }
    if (txn.booking_id) await deps.db.updateBooking(txn.booking_id, { status: "cancelled" })
    await deps.db.insertRefund({
      pos_transaction_id: body.transactionId, requested_by: user, approved_by: user,
      reason: body.reason || "Refund from POS", amount: Number(txn.amount),
      status: "approved", resolved_at: new Date().toISOString(),
    })
    await deps.db.updateRefundAttempt(key, {
      status: "settled", provider_refund_id: result?.refund_id || null,
      updated_at: new Date().toISOString(),
    })
    return Response.json({ success: true, refund_id: result?.refund_id || null })
  }
}

let _post: ((request: Request) => Promise<Response>) | null = null
export async function POST(request: Request) {
  if (!_post) _post = makeRefundPOST({
  db: supabasePaymentDb(),
  sessionUserId: async () => {
    const { getSessionUser } = await import("@/lib/auth")
    return (await getSessionUser())?.id ?? null
  },
  venueRole: async (userId, venueId) => {
    const { getUserVenueRole } = await import("@/lib/auth")
    return getUserVenueRole(userId, venueId)
  },
  providerRefund: createDokuRefund,
  userEmailForBooking: async (bookingId) => {
    const { createAdminClient } = await import("@/lib/supabase/admin")
    const admin = createAdminClient()
    const { data: booking } = await admin.from("bookings").select("user_id").eq("id", bookingId).maybeSingle()
    if (!booking?.user_id) return ""
    const { data } = await admin.from("auth.users").select("email").eq("id", booking.user_id).maybeSingle()
    return data?.email || ""
    },
  })
  return _post(request)
}
