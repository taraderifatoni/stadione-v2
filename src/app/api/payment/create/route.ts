import { useStubProvider } from "@/lib/doku/selector"
import { createDokuPayment } from "@/lib/doku/client"
import { stagingCheckout } from "@/lib/doku/staging-adapter"
import { supabasePaymentDb, type PaymentDb } from "@/lib/payment/adapter"
import { canonicalReference, type CanonicalRef } from "@/lib/payment/decisions"
import { resolvePaymentAmount, buildDokuInvoice } from "@/lib/payment/amount"

/** Only these injected dependencies; no ambient admin client in the handler. */
export interface CreateDeps {
  db: PaymentDb
  sessionUserId: () => Promise<string | null>
  createPayment: typeof createDokuPayment
  siteUrl: string
}

function bad(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export function makeCreatePOST(deps: CreateDeps) {
  return async function POST(request: Request) {
    const body = await request.json().catch(() => null) as {
      bookingId?: string; referenceId?: string; referenceType?: string
      itemName?: string; userName?: string; userEmail?: string; posTransactionId?: string
    } | null
    if (!body) return bad("Invalid JSON body", 400)

    const user = await deps.sessionUserId()
    if (!user) return bad("Butuh sesi login", 401)

    let ref: CanonicalRef
    try { ref = canonicalReference(body) } catch (e) { return bad((e as Error).message, 400) }

    let userId = ""
    let venueId = ""
    let amountSource: { bookingFinalPrice?: number | string | null; planPrice?: number | string | null } = {}
    if (ref.type === "booking") {
      const { data: booking } = await deps.db.booking(ref.id)
      if (!booking) return bad("Booking tidak ditemukan", 404)
      userId = booking.user_id; venueId = booking.venue_id
      amountSource = { bookingFinalPrice: booking.final_price }
    } else {
      const { data: member } = await deps.db.member(ref.id)
      if (!member) return bad("Member tidak ditemukan", 404)
      userId = member.user_id; venueId = member.venue_id
      const { data: plan } = member.plan_id ? await deps.db.plan(member.plan_id) : { data: null }
      amountSource = { planPrice: plan?.price }
    }

    // The payer is the referenced user, or a venue owner/manager acting for them.
    if (userId !== user) {
      const { data: role } = await deps.db.venueRole(user, venueId)
      if (role?.role !== "owner" && role?.role !== "manager") {
        return bad("Tidak berhak membayar referensi ini", 403)
      }
    }

    let amount: number
    try { amount = resolvePaymentAmount(amountSource) } catch (e) { return bad((e as Error).message, 422) }

    // One authenticated server transaction creates intent + canonical invoice + payment
    // record + exact POS mapping BEFORE any provider call. Replays return the same mapping.
    const key = `PAY-${ref.type}-${ref.id}`
    const prepared = await deps.db.prepareCheckout({
      p_key: key, p_ref_type: ref.type, p_ref_id: ref.id,
      p_pos_id: body.posTransactionId || null,
      p_amount: amount, p_venue_id: venueId, p_user_id: userId,
    })
    if (prepared.error) return bad("Gagal menyiapkan checkout", 503)
    if (prepared.data?.ok !== true) return bad(`Referensi/POS tidak valid: ${prepared.data?.reason || "unknown"}`, 422)
    const invoiceNumber = prepared.data.invoice
    const providerRequestId = prepared.data.request_id
    if (typeof invoiceNumber !== "string" || !invoiceNumber.trim()) return bad("Invoice kanonik tidak valid", 422)
    if (typeof providerRequestId !== "string" || !providerRequestId.trim()) {
      return bad("Identitas permintaan provider tidak tersedia", 422)
    }
    if (prepared.data.payment_url) {
      return Response.json({ success: true, payment_url: prepared.data.payment_url,
        invoice: invoiceNumber, replayed: true })
    }

    // Exclusive claim: only one caller may invoke the external provider for this intent.
    const claim = await deps.db.claimIntent(key)
    if (claim.error) return bad("Gagal mengklaim intent", 503)
    if (claim.data?.ok !== true) return bad("Gagal memperoleh klaim checkout", 409)
    const token = claim.data.claim_token
    if (typeof token !== "string" || !token.trim()) return bad("Klaim intent tidak memiliki token", 503)
    if (claim.data.invoice !== invoiceNumber || claim.data.doku_request_id !== providerRequestId) {
      return bad("Klaim tidak cocok dengan checkout yang disiapkan", 409)
    }

    let result: Awaited<ReturnType<typeof deps.createPayment>>
    try {
      result = await deps.createPayment({
        amount,
        invoiceNumber,
        requestId: providerRequestId,
        itemName: body.itemName || "Stadione Pembayaran",
        customerName: body.userName || user,
        customerEmail: body.userEmail || "customer@stadione.pro",
        callbackUrl: `${deps.siteUrl}/my-bookings`,
      })
    } catch {
      // Outcome is UNKNOWN: the provider may have accepted the request before a transport failure.
      // Never assert absence and never expose raw provider text. Existing intent/invoice identity is
      // retained so a retry or reconciliation resolves the same durable correlation.
      return Response.json({
        error: "Status pembayaran belum dapat dipastikan. Jangan bayar ulang; hubungi kasir untuk verifikasi.",
        code: "PROVIDER_OUTCOME_UNKNOWN", invoice: invoiceNumber, request_id: providerRequestId,
        retryable: true,
      }, { status: 502 })
    }
    if (!result?.payment_url) {
      return Response.json({
        error: "Status pembayaran belum dapat dipastikan karena penyedia tidak mengembalikan payment URL. Jangan bayar ulang; hubungi kasir untuk verifikasi.",
        code: "PROVIDER_OUTCOME_UNKNOWN", invoice: invoiceNumber, request_id: providerRequestId,
        retryable: true,
      }, { status: 502 })
    }

    // Atomic fenced completion: require an EXPLICIT success; null/{} never means settled.
    const marked = await deps.db.completeIntent(key, token, invoiceNumber, result.payment_url)
    if (marked.error) return bad("Gagal menyelaraskan intent", 503)
    if (marked.data?.ok !== true) {
      return bad(`Checkout tidak diselesaikan: ${marked.data?.reason || "unknown"}`, 409)
    }

    return Response.json({ success: true, payment_url: result.payment_url, invoice: invoiceNumber })
  }
}

let _post: ((request: Request) => Promise<Response>) | null = null
export async function POST(request: Request) {
  if (!_post) _post = makeCreatePOST({
  db: supabasePaymentDb(),
  sessionUserId: async () => {
    // Lazy import keeps the handler boundary testable and avoids client init at module load.
    const { getSessionUser } = await import("@/lib/auth")
    return (await getSessionUser())?.id ?? null
  },
    createPayment: useStubProvider()
    ? (stagingCheckout) : createDokuPayment,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://stadione.pro",
  })
  return _post(request)
}
