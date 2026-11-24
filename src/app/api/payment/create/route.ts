import { createDokuPayment } from "@/lib/doku/client"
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
      itemName?: string; userName?: string; userEmail?: string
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

    // Durable intent BEFORE the external call: a local failure never creates an
    // unrecoverable orphan checkout or a second collectible invoice.
    const key = `PAY-${ref.type}-${ref.id}`
    let intent = await deps.db.paymentIntent(key)
    if (intent.error) return bad("Gagal membaca intent", 503)
    if (!intent.data) {
      const created = await deps.db.insertIntent({
        idempotency_key: key, reference_type: ref.type, reference_id: ref.id,
        user_id: userId, venue_id: venueId, amount,
        invoice_number: buildDokuInvoice(ref.id), status: "intent",
      })
      if (created.error) {
        intent = await deps.db.paymentIntent(key) // concurrent creator won
        if (!intent.data) return bad("Gagal menyimpan intent", 503)
      } else intent = created
    }
    const invoiceNumber = intent.data!.invoice_number

    // Durable record repair on EVERY path (including provider_created replay).
    async function ensurePaymentRecord(): Promise<number | null> {
      const existing = await deps.db.paymentByInvoice(invoiceNumber)
      if (existing.error) return 503
      if (!existing.data) {
        const ins = await deps.db.insertPayment({
          user_id: userId, venue_id: venueId,
          reference_type: ref.type, reference_id: ref.id,
          amount, status: "pending", doku_invoice_id: invoiceNumber,
        })
        if (ins.error) return 503
      }
      return null
    }

    if (intent.data!.status === "provider_created" && intent.data!.payment_url) {
      const repair = await ensurePaymentRecord()
      if (repair) return bad("Gagal memulihkan catatan pembayaran", repair)
      return Response.json({ success: true, payment_url: intent.data!.payment_url,
        invoice: invoiceNumber, replayed: true })
    }

    // Exclusive claim: only one caller may invoke the external provider for this intent.
    const claim = await deps.db.claimIntent(key)
    if (claim.error) return bad("Gagal mengklaim intent", 503)
    if (claim.data?.ok === false) {
      if (claim.data.reason === "already_created" && claim.data.payment_url) {
        const repair = await ensurePaymentRecord()
        if (repair) return bad("Gagal memulihkan catatan pembayaran", repair)
        const upd = await deps.db.updateIntent(key, { status: "provider_created",
          payment_url: claim.data.payment_url, updated_at: new Date().toISOString() })
        if (upd.error) return bad("Gagal menyelaraskan intent", 503)
        return Response.json({ success: true, payment_url: claim.data.payment_url,
          invoice: invoiceNumber, replayed: true })
      }
      return bad("Intent sedang diproses permintaan lain", 409)
    }

    // Durable correlation BEFORE any external side effect: a callback arriving early
    // can always resolve the invoice to an owned payment record.
    const preflight = await ensurePaymentRecord()
    if (preflight) return bad("Gagal menyiapkan catatan pembayaran", preflight)

    const result = await deps.createPayment({
      amount,
      invoiceNumber,
      itemName: body.itemName || "Stadione Pembayaran",
      customerName: body.userName || user,
      customerEmail: body.userEmail || "customer@stadione.pro",
      callbackUrl: `${deps.siteUrl}/my-bookings`,
    })
    if (!result.payment_url) return bad("Payment URL tidak tersedia", 502)

    const marked = await deps.db.updateIntent(key, {
      status: "provider_created", payment_url: result.payment_url,
      updated_at: new Date().toISOString(),
    })
    if (marked.error) return bad("Checkout dibuat tapi gagal dicatat; retry aman", 503)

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
    createPayment: createDokuPayment,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://stadione.pro",
  })
  return _post(request)
}
