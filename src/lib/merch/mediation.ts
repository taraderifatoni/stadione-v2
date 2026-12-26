import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, hasVendorRole } from "./roles"
import { loadHolidays } from "./calendar"
import { isOfferedSlot, mediationSlots, MEDIATION_REASONS, validMeetingUrl } from "./mediation-rules"
import { sendMail } from "@/lib/mail/send"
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
    return json({
      ok: true, mediations: rows || [], reasons: MEDIATION_REASONS,
      slots: isBuyer ? mediationSlots(new Date(), holidays) : [],
      can_open: isBuyer && o.state === "paid" && f?.decision === "accepted" && !f?.cancelled_at,
    })
  }

  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!isBuyer) return fail(403, "Hanya pembeli yang bisa meminta mediasi")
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
  await audit(actorId, "admin", "mediation_schedule", "order", m.order_id, { mediation: id, emailed: sent })
  return { ok: true as const, emailed: sent, total: ids.size }
}
