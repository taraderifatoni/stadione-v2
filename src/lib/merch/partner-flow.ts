import "server-only"
import { loadSettings } from "./calendar"
import { adminUserIds, notifyMerch, orderParties, vendorUserIds } from "./notify"
import { priceOrder, sellFromPartner, partnerFromSell } from "./price-list"
import { loadPriceTable } from "./price-table"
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
// Mitra pengganti: pesanan yang ditolak atau lewat 24 jam TIDAK dipindah otomatis. CS menindaklanjuti dulu. Sistem hanya
// menyiapkan saran satu mitra yang harganya muat di uang yang sudah dibayar pembeli; admin yang memutuskan memakainya.
// ---------------------------------------------------------------------------
export async function suggestReassign(orderId: string): Promise<{ ok: boolean; slotId?: string; reason?: string }> {
  const db = createAdminClient()
  const { data: f } = await db.from("merch_fulfillments").select("*").eq("order_id", orderId).maybeSingle()
  if (!f || !["declined", "expired"].includes(f.decision)) return { ok: false, reason: "Pesanan tidak perlu mitra baru" }
  const { data: order } = await db.from("merch_orders").select("snapshot,rush_idr").eq("id", orderId).maybeSingle()
  const spec = (order?.snapshot as any)?.design || {}
  const product = String(spec.product || "")
  const qty = Number(spec.qty || (order?.snapshot as any)?.qty || 0)
  const zone = String(spec.shipping?.zone || "DIY")
  const paidUnit = Number(spec.pricing?.unit_idr || 0)
  const days = Number(f.promised_days) || 10
  if (!product || !qty || !paidUnit) return { ok: false, reason: "Data pesanan tidak lengkap" }
  const pm = (order?.snapshot as any)?.design?.price
  const match = await smartMatch({ product, qty, zone, item: pm?.item, pkg: pm?.package })
  const skip = new Set<string>(f.declined_vendors || [])
  const rushOrder = Number(order?.rush_idr || 0) > 0
  for (const o of match.options) {
    if (o.unavailable_reason || !o.slot_id || skip.has(o.vendor_id)) continue
    if (o.unit_idr > paidUnit) continue // harga mitra baru harus muat di uang yang sudah dibayar
    if (rushOrder ? (o.rush_min_days == null || o.rush_min_days > days) : o.standard_days > days) continue
    await db.from("merch_fulfillments").update({ suggested_slot: o.slot_id, suggested_at: new Date().toISOString() })
      .eq("order_id", orderId).in("decision", ["declined", "expired"])
    await audit(null, "system", "order_reassign_suggested", "merch_orders", orderId, { vendor: o.vendor_id })
    return { ok: true, slotId: o.slot_id }
  }
  await db.from("merch_fulfillments").update({ suggested_slot: null }).eq("order_id", orderId)
  await audit(null, "system", "order_reassign_none", "merch_orders", orderId, {})
  return { ok: false, reason: "Belum ada mitra lain yang tersedia dengan harga yang muat" }
}

/** Tandai yang lewat 24 jam, lalu siapkan saran mitra pengganti. Aman dipanggil berulang. */
export async function sweepDecisions(): Promise<{ expired: number; suggested: number; stuck: number }> {
  const db = createAdminClient()
  const { data: exp } = await db.rpc("merch_expire_decisions", {})
  const expired = Array.isArray(exp) ? exp.length : 0
  // Beri tanda untuk CS: mitra menolak atau tidak menjawab.
  const { data: newly } = await db.from("merch_fulfillments").update({ cs_flagged_at: new Date().toISOString() })
    .in("decision", ["declined", "expired"]).is("cs_flagged_at", null).select("order_id")
  if (newly?.length) {
    const admins = await adminUserIds()
    for (const r of newly as any[]) await notifyMerch(admins, "merch.cs_needed", "Mitra tidak menjawab pesanan", "Perlu tindak lanjut CS.", "/merch/admin", `cs:${r.order_id}`)
  }
  const { data: open } = await db.from("merch_fulfillments").select("order_id").in("decision", ["declined", "expired"])
    .is("suggested_slot", null).limit(50)
  let suggested = 0, stuck = 0
  for (const r of (open || []) as any[]) {
    const res = await suggestReassign(r.order_id)
    if (res.ok) suggested++; else stuck++
  }
  return { expired, suggested, stuck }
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
  const parties = await orderParties(orderId)
  if (data === "expired") { await suggestReassign(orderId); await notifyMerch(await adminUserIds(), "merch.cs_needed", "Mitra tidak menjawab pesanan", "Perlu tindak lanjut CS.", "/merch/admin", `cs:${orderId}`); return fail(409, "Batas 24 jam sudah lewat. Tim CS akan menindaklanjuti pesanan ini.") }
  if (data === "declined") { await suggestReassign(orderId); await notifyMerch(await adminUserIds(), "merch.cs_needed", "Mitra menolak pesanan", "Perlu tindak lanjut CS.", "/merch/admin", `cs:${orderId}`) }
  if (data === "accepted" && parties.buyer) await notifyMerch([parties.buyer], "merch.order_decided", "Mitra menerima pesananmu", "Hitungan hari kerja sudah dimulai. Lihat perkiraan tanggal siap di halaman pesanan.", `/merch/orders/${orderId}`, `dec:${orderId}`)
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
    const markup = (await loadSettings()).markup_pct
    const item = str(input.item || "atasan", 20), pkg = str(input.package, 20)
    const { data: pp } = await db.from("merch_partner_prices").select("price_idr").eq("service_id", svc.id).eq("item", item).eq("package", pkg).maybeSingle()
    const lp = priceOrder({ item, pkg, qty, sizes: [], partnerUnit: pp ? Number(pp.price_idr) : null, markupPct: markup }, await loadPriceTable())
    if (lp.error) return fail(400, lp.error)
    const list = lp.unit_idr
    const bad = validateOffer(list, offer)
    if (bad) return fail(422, bad)
    // Satu rangkaian nego (maksimal dua putaran) per pembeli per mitra dalam 7 hari, apa pun hasilnya,
    // supaya harga terendah mitra tidak bisa ditemukan dengan mencoba-coba.
    const since = iso(now - 7 * 24 * HOUR)
    const { data: recent } = await db.from("merch_negotiations").select("id,status").eq("buyer_id", ctx.user.id).eq("vendor_id", svc.vendor_id)
      .gte("created_at", since).limit(1)
    if (recent?.length) {
      return fail(409, ["offered", "countered"].includes(recent[0].status)
        ? "Tawaranmu ke mitra ini masih menunggu jawaban"
        : "Kamu sudah menawar ke mitra ini minggu ini. Coba lagi 7 hari lagi, atau pesan dengan harga biasa.")
    }
    // Harga terendah mitra dinyatakan dalam bagian mitra; dibandingkan sebagai harga jual setelah markup.
    const floor = svc.floor_unit_idr == null ? null : sellFromPartner(Number(svc.floor_unit_idr), markup)
    const accepted = autoAccepts(offer, floor)
    const { data, error } = await db.from("merch_negotiations").insert({
      buyer_id: ctx.user.id, vendor_id: svc.vendor_id, service_id: svc.id, slot_id: slotId, qty,
      list_unit_idr: list, offer_unit_idr: offer, round: 1,
      status: accepted ? "accepted" : "offered", agreed_unit_idr: accepted ? offer : null,
      locked_until: accepted ? iso(now + NEGOTIATION_LOCK_HOURS * HOUR) : null,
      answer_due_at: iso(now + NEGOTIATION_ANSWER_HOURS * HOUR),
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal mengirim tawaran")
    if (!accepted) await notifyMerch(await vendorUserIds(svc.vendor_id), "merch.nego_offer", "Ada tawaran harga baru", `${qty} jersey ditawar. Jawab dalam 24 jam.`, "/merch/partner", `ng:${data.id}`)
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
    const accepted = autoAccepts(offer, svc?.floor_unit_idr == null ? null : sellFromPartner(Number(svc.floor_unit_idr), (await loadSettings()).markup_pct))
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
  const m = (await loadSettings()).markup_pct
  return ((data || []) as any[]).map(n => ({
    ...n,
    list_receive_idr: partnerFromSell(n.list_unit_idr, m), offer_receive_idr: partnerFromSell(n.offer_unit_idr, m),
    counter_receive_idr: n.counter_unit_idr ? partnerFromSell(n.counter_unit_idr, m) : null,
  }))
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
  const floor = svc?.floor_unit_idr == null ? null : sellFromPartner(Number(svc.floor_unit_idr), (await loadSettings()).markup_pct)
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
  await notifyMerch([n.buyer_id], "merch.nego_answer", answer === "accept" ? "Tawaranmu diterima" : answer === "counter" ? "Mitra membalas tawaranmu" : "Tawaranmu ditolak", answer === "accept" ? "Harga nego berlaku 48 jam. Lanjut pesan sekarang." : "Buka studio untuk melihat jawabannya.", "/merch/my", `na:${id}:${answer}`)
  return json({ ok: true })
}

// ---------------------------------------------------------------------------
// Pemberitahuan telat (mitra) dan jawaban pembeli
// ---------------------------------------------------------------------------
export async function partnerDelayNotice(ctx: SessionContext, vendorId: string, input: Record<string, unknown>) {
  const orderId = str(input.orderId, 40), newOn = str(input.newReadyOn, 10), reason = str(input.reason, 300)
  if (!isUuid(orderId) || !/^\d{4}-\d{2}-\d{2}$/.test(newOn)) return fail(400, "Data pemberitahuan tidak valid")
  if (!reason) return fail(400, "Pilih alasan keterlambatan")
  const db = createAdminClient()
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", orderId).maybeSingle()
  if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan mitra tidak ditemukan")
  const { error } = await db.rpc("merch_delay_propose", { p_order: orderId, p_actor: ctx.user.id, p_new_on: newOn, p_reason: reason })
  if (error) {
    if (/forbidden/.test(error.message)) return fail(403, "Tidak berwenang")
    if (/date not later/.test(error.message)) return fail(422, "Tanggal baru harus setelah tanggal janji")
    if (/cannot delay/.test(error.message)) return fail(409, "Pesanan ini tidak bisa diberi pemberitahuan telat")
    if (/duplicate|unique/.test(error.message)) return fail(409, "Pemberitahuan sebelumnya masih menunggu jawaban pembeli")
    return fail(500, "Gagal mengirim pemberitahuan")
  }
  const { buyer } = await orderParties(orderId)
  if (buyer) await notifyMerch([buyer], "merch.delay_notice", "Mitra memberi kabar jadwal mundur", "Setujui atau tidak setujui jadwal baru di halaman pesanan.", `/merch/orders/${orderId}`, `dl:${orderId}:${newOn}`)
  return json({ ok: true })
}

export async function buyerDelayDecide(buyerId: string, input: Record<string, unknown>) {
  const id = str(input.delayId, 40)
  if (!isUuid(id)) return fail(400, "Pemberitahuan tidak valid")
  const db = createAdminClient()
  const { data, error } = await db.rpc("merch_delay_decide", { p_delay: id, p_buyer: buyerId, p_agree: input.agree === true })
  if (error) return fail(/already/.test(error.message) ? 409 : /owner/.test(error.message) ? 404 : 500, /already/.test(error.message) ? "Sudah dijawab" : "Gagal menyimpan jawaban")
  return json({ ok: true, result: data })
}

/** Pembeli menjawab pesan CS: tunggu 24 jam lagi atau uang kembali. */
export async function buyerChoose(buyerId: string, orderId: string, choice: unknown) {
  if (choice !== "wait" && choice !== "refund") return fail(400, "Pilihan tidak valid")
  const db = createAdminClient()
  const { data, error } = await db.rpc("merch_buyer_choose", { p_order: orderId, p_buyer: buyerId, p_choice: choice })
  if (error) return fail(409, "Pilihan ini sudah tidak tersedia untuk pesananmu")
  return json({ ok: true, result: data })
}

export async function buyerCancel(buyerId: string, orderId: string) {
  const db = createAdminClient()
  const { error } = await db.rpc("merch_cancel_order", { p_order: orderId, p_buyer: buyerId })
  if (error) {
    if (/production started/.test(error.message)) return fail(409, "Produksi sudah dimulai, kain sudah dipotong, jadi pesanan tidak bisa dibatalkan.")
    return fail(409, "Pesanan ini tidak bisa dibatalkan")
  }
  return json({ ok: true })
}
