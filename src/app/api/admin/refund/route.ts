import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

/** GET: daftar pembayaran bermasalah yang butuh refund/tindakan (belum selesai). POST {id}: tandai selesai. Hanya admin platform. */
export async function GET() {
  const g = await requirePlatformAdmin()
  if ("response" in g) return g.response
  const db = createAdminClient()
  const { data: issues } = await db.from("payment_issues")
    .select("id, kind, detail, created_at, reference_type, reference_id, payment_id, venue_id, venues(name)")
    .is("resolved_at", null).order("created_at", { ascending: true }).limit(200)
  const rows = (issues || []) as any[]
  const payIds = rows.map((r) => r.payment_id).filter(Boolean)
  const { data: pays } = payIds.length ? await db.from("payment_records").select("id, amount, doku_invoice_id, user_id, paid_at").in("id", payIds) : { data: [] }
  const pmap = new Map((pays || []).map((p: any) => [p.id, p]))
  const uids = [...new Set((pays || []).map((p: any) => p.user_id).filter(Boolean))]
  const { data: profs } = uids.length ? await db.from("user_profiles").select("user_id, full_name").in("user_id", uids) : { data: [] }
  const names = new Map((profs || []).map((p: any) => [p.user_id, p.full_name]))
  return NextResponse.json({
    items: rows.map((r) => {
      const p: any = pmap.get(r.payment_id)
      return {
        id: r.id, kind: r.kind, reason: r.detail, created_at: r.created_at, venue: r.venues?.name ?? null,
        amount: p ? Number(p.amount) : null, invoice: p?.doku_invoice_id ?? null, paid_at: p?.paid_at ?? null,
        payer: p ? (names.get(p.user_id) || "Pembayar") : "-", reference_type: r.reference_type, reference_id: r.reference_id,
      }
    }),
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: NextRequest) {
  const g = await requirePlatformAdmin()
  if ("response" in g) return g.response
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  if (typeof body?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "id tidak valid" }, { status: 400 })
  const { data, error } = await createAdminClient().from("payment_issues")
    .update({ resolved_at: new Date().toISOString(), resolved_by: g.userId }).eq("id", body.id).is("resolved_at", null).select("id").maybeSingle()
  if (error) return NextResponse.json({ error: "Gagal menyimpan" }, { status: 500 })
  if (!data) return NextResponse.json({ error: "Sudah selesai atau tidak ditemukan" }, { status: 404 })
  return NextResponse.json({ success: true })
}
