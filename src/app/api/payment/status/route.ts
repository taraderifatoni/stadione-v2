import { supabasePaymentDb } from "@/lib/payment/adapter"

/** Authenticated, authoritative checkout status from server-owned records. No provider call. */
export async function POST(request: Request) {
  const db = supabasePaymentDb()
  const { getSessionUser } = await import("@/lib/auth")
  const user = await getSessionUser()
  if (!user) return Response.json({ error: "Butuh sesi login" }, { status: 401 })

  const body = await request.json().catch(() => null) as { invoice?: string; requestId?: string } | null
  const invoice = typeof body?.invoice === "string" ? body.invoice.trim() : ""
  if (!invoice) return Response.json({ error: "invoice wajib" }, { status: 400 })

  const rec = await db.paymentByInvoice(invoice)
  if (rec.error) return Response.json({ error: "Gagal membaca status" }, { status: 503 })
  const row = rec.data as any
  const venueId = row?.venue_id as string | undefined
  if (!venueId) return Response.json({ ok: true, status: "unknown", invoice }, { status: 200 })

  const role = await db.venueRole(user.id, venueId)
  if (role.error) return Response.json({ error: "Gagal memeriksa akses venue" }, { status: 503 })
  if (!role.data) return Response.json({ error: "Tidak berhak melihat status ini" }, { status: 403 })

  const status = row?.status === "paid" ? "paid"
    : row?.status === "failed" ? "failed" : "pending"
  return Response.json({ ok: true, status, invoice, reference_id: row?.reference_id ?? null }, { status: 200 })
}
