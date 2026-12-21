import { getPacket } from "@/lib/merch/production"
import { fail, json } from "@/lib/merch/http"
import { sessionContext } from "@/lib/merch/roles"
import { createAdminClient } from "@/lib/supabase/admin"
import { isUuid } from "@/lib/merch/http"
export const runtime = "nodejs"
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return fail(400, "Pesanan tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const { data: order } = await db.from("merch_orders").select("id,buyer_id").eq("id", id).maybeSingle()
  if (!order) return fail(404, "Pesanan tidak ditemukan")
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", id).maybeSingle()
  const isVendor = !!f && ctx.vendorIds.includes(f.vendor_id)
  if (order.buyer_id !== ctx.user.id && !isVendor && !ctx.isAdmin && !ctx.isAuditor) return fail(404, "Pesanan tidak ditemukan")
  const packet = await getPacket(id)
  if (!packet) return fail(404, "Paket produksi belum dibuat")
  if (new URL(req.url).searchParams.get("format") === "csv") {
    return new Response(String(packet.csv || ""), {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="produksi-${id.slice(0, 8)}.csv"`, "Cache-Control": "private, no-store" },
    })
  }
  return json({ ok: true, packet })
}
