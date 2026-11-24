import { createAdminClient } from "@/lib/supabase/admin"
import { supabasePaymentDb, type PaymentDb } from "@/lib/payment/adapter"

export interface StatusDeps {
  db: PaymentDb
  sessionUserId: () => Promise<string | null>
  resolve?: (invoice: string, bookingId: string, status: string) => Promise<void>
}
export type CheckoutStatus = "paid" | "failed" | "refunded" | "pending" | "unknown"

/** Authenticated, authoritative checkout status from server-owned records. No provider call.
 *  Lost-response clients may supply only bookingId; correlation is resolved server-side. */
export function makeStatusPOST(deps: StatusDeps) {
  return async function POST(request: Request) {
    const user = await deps.sessionUserId()
    if (!user) return Response.json({ error: "Butuh sesi login" }, { status: 401 })

    const body = await request.json().catch(() => null) as
      { invoice?: string; bookingId?: string; requestId?: string } | null
    const invoice = typeof body?.invoice === "string" ? body.invoice.trim() : ""
    const bookingId = typeof body?.bookingId === "string" ? body.bookingId.trim() : ""
    if (!invoice && !bookingId) return Response.json({ error: "invoice atau bookingId wajib" }, { status: 400 })

    let record = null as any
    if (invoice) {
      const r = await deps.db.paymentByInvoice(invoice)
      if (r.error) return Response.json({ error: "Gagal membaca status" }, { status: 503 })
      record = r.data
    }
    if (!record && bookingId) {
      const r = await deps.db.paymentByReference(bookingId)
      if (r.error) return Response.json({ error: "Gagal membaca status" }, { status: 503 })
      record = r.data
    }
    const venueId = record?.venue_id as string | undefined
    if (!venueId) return Response.json({ ok: true, status: "unknown" as CheckoutStatus,
      invoice: invoice || null, reference_id: bookingId || null }, { status: 200 })

    const role = await deps.db.venueRole(user, venueId)
    if (role.error) return Response.json({ error: "Gagal memeriksa akses venue" }, { status: 503 })
    if (!role.data) return Response.json({ error: "Tidak berhak melihat status ini" }, { status: 403 })

    const raw = String(record?.status || "")
    const status: CheckoutStatus = raw === "paid" ? "paid"
      : raw === "failed" ? "failed"
      : raw === "refunded" ? "refunded"
      : raw === "pending" || raw === "processing" ? "pending" : "unknown"
    const resolvedInvoice = String(record?.doku_invoice_id || invoice || "")
    const referenceId = String(record?.reference_id || bookingId || "")

    if ((status === "paid" || status === "failed" || status === "refunded") && deps.resolve && referenceId) {
      try { await deps.resolve(resolvedInvoice, referenceId, status) }
      catch { return Response.json({ error: "Gagal mencatat status terminal di server" }, { status: 503 }) }
    }
    return Response.json({ ok: true, status, invoice: resolvedInvoice, reference_id: referenceId }, { status: 200 })
  }
}

let _post: ((request: Request) => Promise<Response>) | null = null
export async function POST(request: Request) {
  if (!_post) _post = makeStatusPOST({
    db: supabasePaymentDb(),
    sessionUserId: async () => {
      const { getSessionUser } = await import("@/lib/auth")
      return (await getSessionUser())?.id ?? null
    },
    resolve: async (invoice, bookingId, status) => {
      const admin = createAdminClient()
      const { data, error } = await admin.rpc("w01_resolve_checkout", {
        p_invoice: invoice, p_booking_id: bookingId, p_expected_status: status,
      })
      if (error || !(data as any)?.ok) throw new Error("terminal_resolve_failed")
    },
  })
  return _post(request)
}
