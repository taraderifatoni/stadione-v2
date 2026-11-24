import { useStubProvider } from "@/lib/doku/selector"
import { createDokuRefund, type DokuRefundResult } from "@/lib/doku/refund"
import { stagingRefund, stagingRefundStatus } from "@/lib/doku/staging-adapter"
import { supabasePaymentDb, type PaymentDb } from "@/lib/payment/adapter"
import { classifyRefundResult } from "@/lib/payment/decisions"
import { lookupDecision, preflightDecision } from "@/lib/payment/refund-guard"

export interface RefundDeps {
  db: PaymentDb
  sessionUserId: () => Promise<string | null>
  venueRole: (userId: string, venueId: string) => Promise<string | null>
  providerRefund: (input: any) => Promise<DokuRefundResult>
  lookupRefund: (refundId: string, invoice: string) => Promise<DokuRefundResult | null>
  userEmailForBooking: (bookingId: string) => Promise<string>
}

function bad(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

const REFUND_REASON: Record<string, string> = {
  tender_missing: "Transaksi tidak ditemukan",
  venue_missing: "Venue transaksi tidak ditemukan",
  not_authorized: "Tidak berhak refund",
  invalid_amount: "Nominal refund tidak valid",
  source_not_paid: "Transaksi bukan pembayaran paid yang sah",
  refund_already_started: "Refund untuk transaksi ini sudah diproses",
  unsupported_method: "Metode pembayaran tidak didukung",
  payment_not_paid: "Pembayaran asal tidak paid",
  payment_ambiguous: "Pembayaran asal tidak unik",
  invoice_missing: "Invoice paid tidak ditemukan; refund tidak diproses",
  invoice_mismatch: "Invoice tidak cocok dengan pembayaran asal",
  invoice_mapping_missing: "Pemetaan invoice ke tender tidak ditemukan",
  invoice_mapping_ambiguous: "Pemetaan invoice ke tender ambigu",
  amount_mismatch: "Nominal invoice tidak cocok dengan tender",
  foreign_venue: "Pembayaran asal bukan untuk venue ini",
  correlation_mismatch: "Data pembayaran asal tidak konsisten",
  attempt_invoice_conflict: "Identitas refund tidak cocok dengan invoice asal",
}
function ineligible(reason: string) {
  return Response.json({
    error: REFUND_REASON[reason] || "Refund tidak memenuhi syarat",
    code: "REFUND_NOT_ELIGIBLE", reason,
  }, { status: 409 })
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

    const { data: txn, error: txnErr } = await deps.db.posTransaction(body.transactionId)
    if (txnErr) return bad("Gagal membaca transaksi", 503)
    if (!txn) return bad("Transaksi tidak ditemukan", 404)
    const venueId = txn.shifts?.venue_id
    if (!venueId) return bad("Venue transaksi tidak ditemukan", 409)
    const role = await deps.venueRole(user, venueId)
    if (role !== "owner" && role !== "manager") return bad("Tidak berhak refund", 403)

    const key = `REFUND-${body.transactionId}`
    // Authoritative, read-only trace BEFORE any provider submission or settlement write.
    const pre = await deps.db.refundPreflight(body.transactionId, user, null, key)
    if (pre.error) return bad("Gagal memverifikasi kelayakan refund", 503)
    const decision = preflightDecision(pre.data)
    if (!decision.ok) return ineligible(decision.reason)
    const authoritativeInvoice = pre.data?.invoice ?? null
    const expectedAmount = Number(pre.data?.amount ?? txn.amount)
    const online = pre.data?.online === true

    const prior = await deps.db.refundAttempt(key)
    if (prior.error) return bad("Gagal membaca attempt", 503)

    // Reconcile a persisted provider result on every request — 202 is never terminal.
    if (prior.data?.status === "pending") {
      const stored = prior.data.provider_result
      if (stored?.status === "SUCCESS") {
        if (online && authoritativeInvoice && prior.data.original_invoice
            && prior.data.original_invoice !== authoritativeInvoice) return ineligible("attempt_invoice_conflict")
        const fin = online ? await deps.db.finalizeRefund(key) : await deps.db.finalizeOfflineRefund(key)
        if (fin.error) return bad("Finalisasi gagal; retry", 503)
        if (fin.data?.ok === false) return bad(`Finalisasi ditolak: ${fin.data.reason}`, 409)
        return Response.json({ success: true, refund_id: fin.data?.refund_id, reconciled: true })
      }
      if (stored?.status === "PROCESSING" || stored?.status === "PENDING" || !stored) {
        // Real reconciliation: poll the provider, never a terminal 202.
        let polled: DokuRefundResult | null = null
        let pollFailed = false
        try {
          polled = await deps.lookupRefund(prior.data.provider_refund_id || "", prior.data.original_invoice || "")
        } catch { pollFailed = true }
        if (pollFailed || !polled) {
          return Response.json({
            error: "Status refund belum dapat dipastikan. Jangan ajukan refund ulang; hubungi kasir untuk verifikasi.",
            code: "REFUND_PROVIDER_UNKNOWN", refund_id: prior.data.provider_refund_id || null,
          }, { status: 502 })
        }
        const guard = lookupDecision({
          storedId: prior.data.provider_refund_id,
          storedInvoice: prior.data.original_invoice,
          expectedInvoice: authoritativeInvoice,
          expectedAmount, polled,
        })
        if (guard.verdict === "unknown") {
          return Response.json({
            error: "Status refund belum dapat dipastikan. Jangan ajukan refund ulang; hubungi kasir untuk verifikasi.",
            code: "REFUND_PROVIDER_UNKNOWN", refund_id: prior.data.provider_refund_id || null,
            reason: guard.reason,
          }, { status: 502 })
        }
        if (guard.verdict === "reject") {
          return Response.json({
            error: "Hasil provider bertentangan dengan transaksi asal; refund tidak diselesaikan.",
            code: "REFUND_PROVIDER_MISMATCH", reason: guard.reason,
          }, { status: 409 })
        }
        if (guard.verdict === "failed") {
          await deps.db.updateRefundAttempt(key, { status: "failed", updated_at: new Date().toISOString() })
          return bad("Refund provider gagal", 502)
        }
        const saved = await deps.db.updateRefundAttempt(key, {
          provider_result: { ...(polled || {}), status: polled.status,
            original_invoice_number: prior.data.original_invoice || authoritativeInvoice,
            reason: prior.data.provider_result?.reason || "Refund" },
          updated_at: new Date().toISOString(),
        })
        if (saved.error) return bad("Hasil polling gagal dicatat", 503)
        if (guard.verdict === "pending") {
          return Response.json({ success: true, pending: true, refund_id: polled.refund_id }, { status: 202 })
        }
        const rf = await deps.db.finalizeRefund(key)
        if (rf.error) return bad("Finalisasi gagal; retry", 503)
        if (rf.data?.ok === false) return bad(`Finalisasi ditolak: ${rf.data.reason}`, 409)
        return Response.json({ success: true, refund_id: rf.data?.refund_id, reconciled: true })
      }
      // FAILED stored: fall through to a fresh eligible retry.
      const retried = await deps.db.retryRefundAttempt(key)
      if (retried.error && !retried.data) return bad("Gagal menyiapkan retry", 503)
    }
    if (prior.data?.status === "settled") {
      return Response.json({ success: true, duplicate: true, refund_id: prior.data.provider_refund_id })
    }

    const invoice = authoritativeInvoice

    const customerEmail = txn.booking_id ? await deps.userEmailForBooking(txn.booking_id) : ""
    const claim = (prior.data?.status === "failed")
      ? await deps.db.retryRefundAttempt(key)
      : await deps.db.insertRefundAttempt({
          idempotency_key: key, pos_transaction_id: body.transactionId, status: "pending",
          requested_by_user_id: user, original_invoice: invoice || null,
        })
    if (claim.error && !claim.data) {
      // Unique conflict from a concurrent request is not an outage: re-read state.
      const now = await deps.db.refundAttempt(key)
      if (now.error) return bad("Gagal membaca attempt konkuren", 503)
      if (now.data?.status === "settled") return Response.json({ success: true, duplicate: true })
      if (now.data?.status === "pending") return Response.json({ success: true, pending: true }, { status: 202 })
      return bad("Gagal mengklaim refund", 503)
    }

    let result: DokuRefundResult | null = null
    let threw = false
    if (online) {
      try {
        result = await deps.providerRefund({
          originalInvoiceNumber: invoice ?? undefined,
          amount: expectedAmount,
          reason: body.reason || "Refund from POS",
          customerName: customerEmail.split("@")[0] || "Customer",
          customerEmail,
          ...(body.customerBankCode && body.customerBankAccount && body.customerBankName
            ? { bankCode: body.customerBankCode, bankAccountNumber: body.customerBankAccount,
                bankAccountName: body.customerBankName }
            : { deliveryChannel: "EMAIL" }),
        })
      } catch {
        return Response.json({
          error: "Status refund belum dapat dipastikan. Jangan ajukan refund ulang; hubungi kasir untuk verifikasi.",
          code: "REFUND_PROVIDER_UNKNOWN", refund_id: prior?.data?.provider_refund_id || null,
        }, { status: 502 })
      }
    } else {
      result = { refund_id: "offline", status: "SUCCESS" }
    }
    const freshGuard = lookupDecision({
      storedId: null, storedInvoice: invoice, expectedInvoice: invoice,
      expectedAmount, polled: result,
    })
    if (freshGuard.verdict === "unknown") {
      return Response.json({
        error: "Status refund belum dapat dipastikan. Jangan ajukan refund ulang; hubungi kasir untuk verifikasi.",
        code: "REFUND_PROVIDER_UNKNOWN", refund_id: result?.refund_id || null,
        reason: freshGuard.reason,
      }, { status: 502 })
    }
    if (freshGuard.verdict === "reject") {
      return Response.json({
        error: "Hasil provider bertentangan dengan transaksi asal; refund tidak diselesaikan.",
        code: "REFUND_PROVIDER_MISMATCH", reason: freshGuard.reason,
      }, { status: 409 })
    }
    const state = classifyRefundResult(result, threw)
    const persisted = await deps.db.updateRefundAttempt(key, {
      status: state === "settled" ? "pending" : state,
      provider_refund_id: result?.refund_id || null,
      provider_result: { ...(result || {}), status: result?.status || "FAILED",
        original_invoice_number: invoice, reason: body.reason || "Refund from POS" },
      updated_at: new Date().toISOString(),
    })
    if (persisted.error) return bad("Hasil provider gagal dicatat; retry", 503)
    if (state === "failed") return bad("Refund provider gagal; tidak ada perubahan status", 502)
    if (state === "pending") {
      return Response.json({ success: true, pending: true, refund_id: result?.refund_id }, { status: 202 })
    }

    // Atomic local finalize via RPC; a partial write never returns settled success.
    const fin = online ? await deps.db.finalizeRefund(key) : await deps.db.finalizeOfflineRefund(key)
    if (fin.error) return bad("Finalisasi lokal gagal; retry akan merekonsiliasi", 503)
    if (fin.data?.ok === false) return bad(`Finalisasi ditolak: ${fin.data.reason}`, 409)
    return Response.json({ success: true, refund_id: fin.data?.refund_id || result?.refund_id || null })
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
    providerRefund: useStubProvider()
      ? (stagingRefund) : createDokuRefund,
    lookupRefund: async (refundId, invoice) => {
      if (useStubProvider()) return stagingRefundStatus(refundId, invoice)
      const { checkDokuRefundStatus } = await import("@/lib/doku/refund")
      return checkDokuRefundStatus(refundId, invoice)
    },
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
