import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, hasVendorRole } from "./roles"
import { maskContacts, MASK_NOTICE } from "./chat-mask"
import { notifyMerch, orderParties, vendorUserIds } from "./notify"

type Side = "buyer" | "partner" | "admin"

/** Siapa kamu di pesanan ini: pembeli, mitra pemegang pesanan, atau admin. */
async function sideOf(orderId: string, ctx: NonNullable<Awaited<ReturnType<typeof sessionContext>>>) {
  const db = createAdminClient()
  const { data: o } = await db.from("merch_orders").select("id,buyer_id,state").eq("id", orderId).maybeSingle()
  if (!o) return null
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id,decision,cancelled_at").eq("order_id", orderId).maybeSingle()
  let side: Side | null = null
  if (ctx.isAdmin) side = "admin"
  else if (o.buyer_id === ctx.user.id) side = "buyer"
  else if (f?.vendor_id && hasVendorRole(ctx.grants, f.vendor_id)) side = "partner"
  if (!side) return null
  // Chat hanya untuk pesanan berbayar dan masih berjalan; setelah itu hanya bisa dibaca.
  const open = o.state === "paid" && !f?.cancelled_at && f?.decision !== "declined"
  return { side, open }
}

export async function handleChat(req: Request, orderId: string) {
  if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const who = await sideOf(orderId, ctx)
  if (!who) return fail(404, "Pesanan tidak ditemukan")
  const db = createAdminClient()

  if (req.method === "GET") {
    const { data } = await db.from("merch_messages")
      .select("id,sender_role,body,masked,created_at" + (who.side === "admin" ? ",raw_body,mask_kinds" : ""))
      .eq("order_id", orderId).order("created_at", { ascending: true }).limit(300)
    return json({ ok: true, open: who.open, side: who.side, notice: MASK_NOTICE, messages: data || [] })
  }

  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!who.open) return fail(409, "Chat untuk pesanan ini sudah ditutup")
  if (!(await allowRate(`chat:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu banyak pesan, coba lagi sebentar")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const text = String(parsed.value.body ?? "").replace(/\s+/g, " ").trim().slice(0, 1000)
  if (!text) return fail(400, "Pesan kosong")
  const m = maskContacts(text)
  const { data, error } = await db.from("merch_messages").insert({
    order_id: orderId, sender_id: ctx.user.id, sender_role: who.side, body: m.text, raw_body: m.masked ? text : null,
    masked: m.masked, mask_kinds: m.kinds,
  }).select("id,sender_role,body,masked,created_at").single()
  if (error) return fail(500, "Pesan gagal terkirim")
  {
    const pt = await orderParties(orderId)
    const vend = pt.vendor ? await vendorUserIds(pt.vendor) : []
    const to = who.side === "buyer" ? vend : who.side === "partner" ? (pt.buyer ? [pt.buyer] : []) : [...(pt.buyer ? [pt.buyer] : []), ...vend]
    const bucket = Math.floor(Date.now() / 600_000)
    await notifyMerch(to.filter(u => u !== ctx.user.id), "merch.chat", "Pesan baru di pesananmu", "Buka chat pesanan untuk membalas.", who.side === "buyer" ? "/merch/partner" : `/merch/orders/${orderId}`, `chat:${orderId}:${who.side}:${bucket}`)
  }
  if (m.masked) await audit(ctx.user.id, who.side, "chat_masked", "order", orderId, { kinds: m.kinds })
  return json({ ok: true, message: data, notice: m.masked ? MASK_NOTICE : null })
}
