import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, hasVendorRole } from "./roles"
import { loadHolidays } from "./calendar"
import { isOfferedSlot, mediationSlots, MEDIATION_REASONS, validMeetingUrl } from "./mediation-rules"
import { sendMail } from "@/lib/mail/send"
import { adminUserIds, notifyMerch, orderParties, vendorUserIds } from "./notify"
import { notificationEmail } from "@/lib/mail/templates"

const when = (iso: string) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso)) + " WIB"

async function emailOf(userId: string): Promise<string | null> {
  const { data } = await createAdminClient().auth.admin.getUserById(userId)
  return data?.user?.email || null
}

/** Pembeli membuka mediasi atau melihat statusnya; mitra pemegang pesanan melihat jadwalnya. */
export async function handleMediation(req: Request, orderId: string) {
  if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const { data: o } = await db.from("merch_orders").select("id,buyer_id,state").eq("id", orderId).maybeSingle()
  if (!o) return fail(404, "Pesanan tidak ditemukan")
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id,decision,cancelled_at").eq("order_id", orderId).maybeSingle()
  const isBuyer = o.buyer_id === ctx.user.id
  const isPartner = !!f?.vendor_id && hasVendorRole(ctx.grants, f.vendor_id)
  if (!isBuyer && !isPartner && !ctx.isAdmin) return fail(404, "Pesanan tidak ditemukan")

  if (req.method === "GET") {
    const { data: rows } = await db.from("merch_mediations").select("id,reason,preferred_at,status,meeting_url,scheduled_at,created_at")
      .eq("order_id", orderId).order("created_at", { ascending: false }).limit(5)
    const holidays = await loadHolidays()
    const { data: rp } = isBuyer ? await db.from("merch_reprints").select("id,status,created_at").eq("order_id", orderId).order("created_at", { ascending: false }).limit(1).maybeSingle() : { data: null }
    return json({
      ok: true, reprint: rp || null, mediations: rows || [], reasons: MEDIATION_REASONS,
      slots: isBuyer ? mediationSlots(new Date(), holidays) : [],
      can_open: isBuyer && o.state === "paid" && f?.decision === "accepted" && !f?.cancelled_at,
    })
  }

  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!isBuyer) return fail(403, "Hanya pembeli yang bisa meminta mediasi")
  const peek = await readJson(req.clone(), 4096)
  if (peek.ok && peek.value.action === "reprint_delivered") {
    const { data: rp } = await db.from("merch_reprints").select("id").eq("order_id", orderId).eq("status", "shipped").maybeSingle()
    if (!rp) return fail(409, "Belum ada cetak ulang yang dikirim")
    const r = await reprintAdvance({ userId: ctx.user.id, vendorIds: [] }, rp.id, "delivered")
    return r.ok ? json({ ok: true }) : fail(r.status, r.error)
  }
  if (o.state !== "paid" || f?.decision !== "accepted" || f?.cancelled_at) return fail(409, "Mediasi hanya untuk pesanan yang sedang berjalan")
  if (!(await allowRate(`mediation:${ctx.user.id}`, 5, 3600))) return fail(429, "Terlalu banyak permintaan")
  const parsed = await readJson(req, 4096)
  if (!parsed.ok) return parsed.response
  const reason = String(parsed.value.reason ?? "")
  const detail = String(parsed.value.detail ?? "").trim().slice(0, 1000)
  const slot = String(parsed.value.slot ?? "")
  if (!(MEDIATION_REASONS as readonly string[]).includes(reason)) return fail(400, "Pilih alasan")
  const holidays = await loadHolidays()
  if (!slot || !isOfferedSlot(slot, new Date(), holidays)) return fail(400, "Pilih jam yang tersedia")
  const { data, error } = await db.from("merch_mediations").insert({
    order_id: orderId, opened_by: ctx.user.id, reason, detail, preferred_at: new Date(slot).toISOString(),
  }).select("id").single()
  if (error) return fail(409, "Sudah ada mediasi yang berjalan untuk pesanan ini")
  await audit(ctx.user.id, "buyer", "mediation_open", "order", orderId, { reason })
  await notifyMerch(await adminUserIds(), "merch.mediation_open", "Permintaan mediasi baru", `Pesanan #${orderId.slice(0, 8)}: ${reason}`, "/merch/admin", `md:${data.id}`)
  return json({ ok: true, id: data.id })
}

/** Admin: daftar mediasi dan penjadwalan dengan tautan rapat. */
export async function mediationQueue() {
  const db = createAdminClient()
  const { data } = await db.from("merch_mediations").select("id,order_id,reason,detail,preferred_at,status,meeting_url,scheduled_at,created_at")
    .in("status", ["requested", "scheduled"]).order("preferred_at", { ascending: true }).limit(100)
  return data || []
}

export async function mediationSchedule(actorId: string, id: string, url: string) {
  if (!isUuid(id)) return { ok: false as const, status: 400, error: "Mediasi tidak valid" }
  if (!validMeetingUrl(url)) return { ok: false as const, status: 400, error: "Tempel tautan Google Meet atau Zoom yang resmi" }
  const db = createAdminClient()
  const { data: m } = await db.from("merch_mediations").select("*").eq("id", id).maybeSingle()
  if (!m || !["requested", "scheduled"].includes(m.status)) return { ok: false as const, status: 409, error: "Mediasi tidak aktif" }
  const clean = url.trim()
  await db.from("merch_mediations").update({ status: "scheduled", meeting_url: clean, scheduled_by: actorId, scheduled_at: new Date().toISOString() }).eq("id", id)
  // Email ke pembeli dan semua pemilik/operator mitra pemegang pesanan.
  const { data: o } = await db.from("merch_orders").select("buyer_id").eq("id", m.order_id).maybeSingle()
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", m.order_id).maybeSingle()
  const ids = new Set<string>(); if (o?.buyer_id) ids.add(o.buyer_id)
  if (f?.vendor_id) {
    const { data: roles } = await db.from("merch_roles").select("user_id").eq("vendor_id", f.vendor_id).in("role", ["vendor_owner", "vendor_operator"])
    for (const r of roles || []) ids.add(r.user_id)
  }
  let sent = 0
  for (const uid of ids) {
    const to = await emailOf(uid)
    if (!to) continue
    const t = notificationEmail({
      title: "Jadwal mediasi pesananmu",
      body: `Mediasi pesanan #${String(m.order_id).slice(0, 8)} dijadwalkan ${when(m.preferred_at)}. Masuk lewat tautan ini: ${clean}`,
      link: clean,
    })
    if ((await sendMail({ to, ...t })).ok) sent++
  }
  await notifyMerch([...ids], "merch.mediation_ready", "Jadwal mediasi sudah siap", `Mediasi pesanan #${String(m.order_id).slice(0, 8)}: ${when(m.preferred_at)}. Buka tautan rapat dari halaman pesanan.`, `/merch/orders/${m.order_id}`, `mr:${id}:${clean}`)
  await audit(actorId, "admin", "mediation_schedule", "order", m.order_id, { mediation: id, emailed: sent })
  return { ok: true as const, emailed: sent, total: ids.size }
}

/** Admin memutuskan hasil mediasi. Salah mitra: cetak ulang gratis dibuat dan pencairan pesanan asli ditahan. */
export async function mediationDecide(actorId: string, id: string, outcome: string, note: string) {
  if (!isUuid(id)) return { ok: false as const, status: 400, error: "Mediasi tidak valid" }
  if (!["partner_fault", "buyer_fault", "no_issue"].includes(outcome)) return { ok: false as const, status: 400, error: "Pilih hasil mediasi" }
  const db = createAdminClient()
  const { data: m } = await db.from("merch_mediations").select("*").eq("id", id).maybeSingle()
  if (!m || m.status !== "scheduled") return { ok: false as const, status: 409, error: "Jadwalkan mediasi dulu, lalu putuskan hasilnya setelah rapat" }
  const { data: claimed } = await db.from("merch_mediations").update({ status: "done", outcome, outcome_note: note.slice(0, 500), decided_by: actorId, decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "scheduled").select("id").maybeSingle()
  if (!claimed) return { ok: false as const, status: 409, error: "Hasil mediasi sudah diputuskan" }
  const { buyer, vendor } = await orderParties(m.order_id)
  if (outcome === "partner_fault" && vendor) {
    const { error } = await db.from("merch_reprints").insert({ order_id: m.order_id, mediation_id: id, vendor_id: vendor, note: note.slice(0, 500), created_by: actorId })
    if (!error) {
      await db.from("merch_payouts").update({ status: "held" }).eq("order_id", m.order_id).eq("status", "pending")
      await notifyMerch(await vendorUserIds(vendor), "merch.reprint", "Cetak ulang gratis untuk pesanan ini", "Hasil mediasi: kesalahan ada di produksi. Buat ulang dan kirim tanpa biaya tambahan.", "/merch/partner", `rp:${id}`)
      if (buyer) await notifyMerch([buyer], "merch.reprint", "Pesananmu dicetak ulang gratis", "Hasil mediasi memihakmu. Kami kabari saat dikirim.", `/merch/orders/${m.order_id}`, `rp:${id}`)
    }
  } else if (buyer) {
    await notifyMerch([buyer], "merch.mediation_ready", "Hasil mediasi pesananmu", outcome === "buyer_fault" ? "Hasil mediasi: pesanan sudah sesuai data yang kamu setujui." : "Hasil mediasi: tidak ditemukan masalah pada pesanan.", `/merch/orders/${m.order_id}`, `mo:${id}`)
  }
  await audit(actorId, "admin", "mediation_decide", "order", m.order_id, { mediation: id, outcome })
  return { ok: true as const }
}

/** Mitra maju satu langkah: requested -> making -> shipped. Pembeli menutup dengan delivered. */
export async function reprintAdvance(actor: { userId: string; vendorIds: string[]; isBuyerOf?: (orderId: string) => Promise<boolean> }, id: string, to: string) {
  if (!isUuid(id)) return { ok: false as const, status: 400, error: "Cetak ulang tidak valid" }
  const db = createAdminClient()
  const { data: r } = await db.from("merch_reprints").select("*").eq("id", id).maybeSingle()
  if (!r) return { ok: false as const, status: 404, error: "Cetak ulang tidak ditemukan" }
  const next: Record<string, string> = { requested: "making", making: "shipped" }
  if (to === "delivered") {
    const { data: o } = await db.from("merch_orders").select("buyer_id").eq("id", r.order_id).maybeSingle()
    if (o?.buyer_id !== actor.userId) return { ok: false as const, status: 403, error: "Hanya pembeli yang bisa memastikan barang diterima" }
    if (r.status !== "shipped") return { ok: false as const, status: 409, error: "Cetak ulang belum dikirim" }
  } else {
    if (!actor.vendorIds.includes(r.vendor_id)) return { ok: false as const, status: 404, error: "Cetak ulang tidak ditemukan" }
    if (next[r.status] !== to) return { ok: false as const, status: 409, error: "Langkah tidak sesuai urutan" }
  }
  const { data: upd } = await db.from("merch_reprints").update({ status: to, updated_at: new Date().toISOString() }).eq("id", id).eq("status", r.status).select("id").maybeSingle()
  if (!upd) return { ok: false as const, status: 409, error: "Status sudah berubah" }
  if (to === "delivered") await db.from("merch_payouts").update({ status: "pending" }).eq("order_id", r.order_id).eq("status", "held")
  if (to === "shipped") { const { buyer } = await orderParties(r.order_id); if (buyer) await notifyMerch([buyer], "merch.reprint", "Cetak ulang dikirim", "Konfirmasi saat barang sudah kamu terima.", `/merch/orders/${r.order_id}`, `rps:${id}`) }
  return { ok: true as const }
}
