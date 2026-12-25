import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, hasVendorRole, type SessionContext } from "./roles"
import { smartMatch, tierUnitIdr } from "./pricing"
import {
  NEGOTIATION_ANSWER_HOURS, NEGOTIATION_LOCK_HOURS, NEGOTIATION_MAX_ROUNDS,
  autoAccepts, canNegotiate, partnerAnswerError, validateOffer,
} from "./partner-rules"

const HOUR = 3600_000
const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const int = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) ? n : NaN }
const iso = (ms: number) => new Date(ms).toISOString()

// ---------------------------------------------------------------------------
// Pindah mitra: pesanan yang ditolak atau lewat 24 jam dipindah ke mitra tersedia berikutnya.
// ---------------------------------------------------------------------------
export async function reassignOrder(orderId: string, actorId: string | null): Promise<{ ok: boolean; vendorId?: string; reason?: string }> {
  const db = createAdminClient()
  const { data: f } = await db.from("merch_fulfillments").select("*").eq("order_id", orderId).maybeSingle()
  if (!f || !["declined", "expired"].includes(f.decision)) return { ok: false, reason: "Pesanan tidak perlu dipindah" }
  const { data: order } = await db.from("merch_orders").select("snapshot").eq("id", orderId).maybeSingle()
  const spec = (order?.snapshot as any)?.design || {}
  const product = String(spec.product || "")
  const qty = Number(spec.qty || (order?.snapshot as any)?.qty || 0)
  const zone = String(spec.shipping?.zone || "DIY")
  if (!product || !qty) return { ok: false, reason: "Data pesanan tidak lengkap" }
  const match = await smartMatch({ product, qty, zone })
  const skip = new Set<string>(f.declined_vendors || [])
  for (const o of match.options) {
    if (o.unavailable_reason || !o.slot_id || skip.has(o.vendor_id)) continue
    const { data, error } = await db.rpc("merch_reassign", { p_order: orderId, p_new_slot: o.slot_id, p_actor: actorId })
    if (!error) {
      await audit(actorId, "system", "order_reassigned", "merch_orders", orderId, { to: data })
      return { ok: true, vendorId: String(data) }
    }
  }
  await audit(actorId, "system", "order_reassign_failed", "merch_orders", orderId, {})
  return { ok: false, reason: "Belum ada mitra lain yang tersedia" }
}

/** Tandai yang lewat 24 jam, lalu pindahkan semua yang ditolak atau kedaluwarsa. Aman dipanggil berulang. */
export async function sweepDecisions(): Promise<{ expired: number; moved: number; stuck: number }> {
  const db = createAdminClient()
  const { data: exp } = await db.rpc("merch_expire_decisions", {})
  const expired = Array.isArray(exp) ? exp.length : 0
  const { data: open } = await db.from("merch_fulfillments").select("order_id").in("decision", ["declined", "expired"]).limit(50)
  let moved = 0, stuck = 0
  for (const r of (open || []) as any[]) {
    const res = await reassignOrder(r.order_id, null)
    if (res.ok) moved++; else stuck++
  }
  return { expired, moved, stuck }
}

// ---------------------------------------------------------------------------
// Mitra menerima atau menolak pesanan yang sudah dibayar
// ---------------------------------------------------------------------------
export async function partnerDecide(ctx: SessionContext, vendorId: string, input: Record<string, unknown>) {
  const orderId = str(input.orderId, 40)
  if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
  const accept = input.accept === true
  const db = createAdminClient()
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", orderId).maybeSingle()
  if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan mitra tidak ditemukan")
  const { data, error } = await db.rpc("merch_partner_decide", {
    p_order: orderId, p_actor: ctx.user.id, p_accept: accept, p_reason: str(input.reason, 300),
  })
  if (error) {
    if (/forbidden/.test(error.message)) return fail(403, "Tidak berwenang untuk pesanan ini")
    if (/already decided/.test(error.message)) return fail(409, "Pesanan ini sudah dijawab")
    return fail(500, "Gagal menyimpan jawaban")
  }
  if (data === "expired") { await reassignOrder(orderId, null); return fail(409, "Batas 24 jam sudah lewat. Pesanan dipindahkan ke mitra lain.") }
  if (data === "declined") await reassignOrder(orderId, ctx.user.id)
  return json({ ok: true, decision: data })
}

// ---------------------------------------------------------------------------
// Nego (pesanan 13 pcs ke atas). Harga terendah mitra (floor) tidak pernah dikirim ke pembeli.
// ---------------------------------------------------------------------------
async function expireNegotiations() {
  const db = createAdminClient()
  const now = new Date().toISOString()
  await db.from("merch_negotiations").update({ status: "expired", updated_at: now })
    .in("status", ["offered", "countered"]).lt("answer_due_at", now)
  await db.from("merch_negotiations").update({ status: "expired", updated_at: now })
    .eq("status", "accepted").lt("locked_until", now)
}

const buyerView = (n: any) => ({
  id: n.id, vendor_id: n.vendor_id, slot_id: n.slot_id, service_id: n.service_id, qty: n.qty,
  list_unit_idr: n.list_unit_idr, offer_unit_idr: n.offer_unit_idr, counter_unit_idr: n.counter_unit_idr,
  agreed_unit_idr: n.agreed_unit_idr, round: n.round, status: n.status,
  answer_due_at: n.answer_due_at, locked_until: n.locked_until,
})

export async function handleNegotiate(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  await expireNegotiations()
  if (req.method === "GET") {
    const slotId = new URL(req.url).searchParams.get("slotId")
    let q = db.from("merch_negotiations").select("*").eq("buyer_id", ctx.user.id).order("created_at", { ascending: false }).limit(20)
    if (slotId && isUuid(slotId)) q = q.eq("slot_id", slotId)
    const { data } = await q
    return json({ ok: true, negotiations: ((data || []) as any[]).map(buyerView) })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`nego:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu sering")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const action = str(input.action, 20)
  const now = Date.now()

  if (action === "offer") {
    const slotId = str(input.slotId, 40), qty = int(input.qty), offer = int(input.offerUnitIdr)
    if (!isUuid(slotId)) return fail(400, "Mitra tidak valid")
    if (!canNegotiate(qty)) return fail(422, "Nego untuk pesanan 13 pcs ke atas")
    const { data: slot } = await db.from("merch_slots").select("*").eq("id", slotId).maybeSingle()
    if (!slot || !slot.active || !slot.service_id || new Date(slot.valid_until).getTime() <= now || slot.remaining < qty || qty < slot.moq) {
      return fail(409, "Mitra ini belum bisa menerima jumlah tersebut")
    }
    const { data: svc } = await db.from("merch_vendor_services").select("*").eq("id", slot.service_id).maybeSingle()
    const { data: vendor } = svc ? await db.from("merch_vendors").select("id,status").eq("id", svc.vendor_id).maybeSingle() : { data: null }
    if (!svc || !svc.active || !vendor || vendor.status !== "verified") return fail(409, "Mitra ini belum tersedia")
    const list = tierUnitIdr(Number(svc.unit_idr), svc.tiers, qty)
    const bad = validateOffer(list, offer)
    if (bad) return fail(422, bad)
    const { data: openOne } = await db.from("merch_negotiations").select("id").eq("buyer_id", ctx.user.id).eq("slot_id", slotId)
      .in("status", ["offered", "countered"]).limit(1)
    if (openOne?.length) return fail(409, "Tawaranmu ke mitra ini masih menunggu jawaban")
    const floor = svc.floor_unit_idr == null ? null : Number(svc.floor_unit_idr)
    const accepted = autoAccepts(offer, floor)
    const { data, error } = await db.from("merch_negotiations").insert({
      buyer_id: ctx.user.id, vendor_id: svc.vendor_id, service_id: svc.id, slot_id: slotId, qty,
      list_unit_idr: list, offer_unit_idr: offer, round: 1,
      status: accepted ? "accepted" : "offered", agreed_unit_idr: accepted ? offer : null,
      locked_until: accepted ? iso(now + NEGOTIATION_LOCK_HOURS * HOUR) : null,
      answer_due_at: iso(now + NEGOTIATION_ANSWER_HOURS * HOUR),
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal mengirim tawaran")
    return json({ ok: true, negotiation: buyerView(data) }, 201)
  }

  const id = str(input.id, 40)
  if (!isUuid(id)) return fail(400, "Nego tidak valid")
  const { data: n } = await db.from("merch_negotiations").select("*").eq("id", id).eq("buyer_id", ctx.user.id).maybeSingle()
  if (!n) return fail(404, "Nego tidak ditemukan")

  if (action === "accept_counter") {
    if (n.status !== "countered" || !n.counter_unit_idr) return fail(409, "Tidak ada balasan untuk diterima")
    const { data, error } = await db.from("merch_negotiations").update({
      status: "accepted", agreed_unit_idr: n.counter_unit_idr, locked_until: iso(now + NEGOTIATION_LOCK_HOURS * HOUR), updated_at: iso(now),
    }).eq("id", id).eq("status", "countered").select("*").maybeSingle()
    if (error || !data) return fail(409, "Balasan sudah berubah")
    return json({ ok: true, negotiation: buyerView(data) })
  }
  if (action === "final_offer") {
    const offer = int(input.offerUnitIdr)
    if (n.status !== "countered" || n.round >= NEGOTIATION_MAX_ROUNDS) return fail(409, "Tidak bisa menawar lagi")
    if (!(offer > n.offer_unit_idr && offer < n.counter_unit_idr)) return fail(422, "Tawaran akhir harus di antara tawaranmu dan balasan mitra")
    const { data: svc } = await db.from("merch_vendor_services").select("floor_unit_idr").eq("id", n.service_id).maybeSingle()
    const accepted = autoAccepts(offer, svc?.floor_unit_idr == null ? null : Number(svc.floor_unit_idr))
    const { data, error } = await db.from("merch_negotiations").update({
      round: 2, offer_unit_idr: offer, counter_unit_idr: null,
      status: accepted ? "accepted" : "offered", agreed_unit_idr: accepted ? offer : null,
      locked_until: accepted ? iso(now + NEGOTIATION_LOCK_HOURS * HOUR) : null,
      answer_due_at: iso(now + NEGOTIATION_ANSWER_HOURS * HOUR), updated_at: iso(now),
    }).eq("id", id).eq("status", "countered").select("*").maybeSingle()
    if (error || !data) return fail(409, "Balasan sudah berubah")
    return json({ ok: true, negotiation: buyerView(data) })
  }
  if (action === "cancel") {
    const { error } = await db.from("merch_negotiations").update({ status: "declined", updated_at: iso(now) })
      .eq("id", id).in("status", ["offered", "countered", "accepted"])
    if (error) return fail(500, "Gagal membatalkan")
    return json({ ok: true })
  }
  return fail(400, "Aksi nego tidak dikenal")
}

/** Sisi mitra: daftar tawaran masuk dan jawabannya. */
export async function partnerNegotiations(vendorId: string) {
  const db = createAdminClient()
  await expireNegotiations()
  const { data } = await db.from("merch_negotiations").select("*").eq("vendor_id", vendorId)
    .in("status", ["offered", "countered"]).order("created_at", { ascending: true }).limit(50)
  return (data || []) as any[]
}

export async function partnerNegotiationAnswer(ctx: SessionContext, vendorId: string, input: Record<string, unknown>) {
  if (!hasVendorRole(ctx.grants, vendorId, ["vendor_owner", "vendor_operator"])) return fail(403, "Tidak berwenang")
  const id = str(input.id, 40), answer = str(input.answer, 10)
  if (!isUuid(id) || !["accept", "counter", "decline"].includes(answer)) return fail(400, "Jawaban tidak valid")
  const db = createAdminClient()
  await expireNegotiations()
  const { data: n } = await db.from("merch_negotiations").select("*").eq("id", id).eq("vendor_id", vendorId).maybeSingle()
  if (!n) return fail(404, "Tawaran tidak ditemukan atau sudah kedaluwarsa")
  const { data: svc } = await db.from("merch_vendor_services").select("floor_unit_idr").eq("id", n.service_id).maybeSingle()
  const floor = svc?.floor_unit_idr == null ? null : Number(svc.floor_unit_idr)
  const counter = answer === "counter" ? int(input.counterUnitIdr) : null
  const bad = partnerAnswerError(n, answer as any, counter, floor)
  if (bad) return fail(422, bad)
  const now = Date.now()
  const patch: Record<string, unknown> = { updated_at: iso(now) }
  if (answer === "accept") Object.assign(patch, { status: "accepted", agreed_unit_idr: n.offer_unit_idr, locked_until: iso(now + NEGOTIATION_LOCK_HOURS * HOUR) })
  else if (answer === "decline") patch.status = "declined"
  else Object.assign(patch, { status: "countered", counter_unit_idr: counter, answer_due_at: iso(now + NEGOTIATION_ANSWER_HOURS * HOUR) })
  const { data, error } = await db.from("merch_negotiations").update(patch).eq("id", id).eq("status", "offered").select("id").maybeSingle()
  if (error || !data) return fail(409, "Tawaran sudah dijawab")
  await audit(ctx.user.id, "vendor", "nego_answer", "merch_negotiations", id, { answer })
  return json({ ok: true })
}
