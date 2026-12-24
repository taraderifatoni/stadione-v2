import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { artOrdersOpen } from "./art-orders"
import { MAX_TEAM_QTY } from "./catalog"
import { allowRate, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { validateOrderRoster, type OrderRosterRow } from "./order-roster"
import { sessionContext } from "./roles"
import { parseDestination } from "./shipping-zone"

const TABLE = "merch_order_waitlist"

/** Status pemesanan studio baru untuk siapa saja, ditambah isian tersimpan bila pemilik desain sudah masuk. */
export async function handleWaitlistGet(req: Request) {
  const open = artOrdersOpen()
  const designId = new URL(req.url).searchParams.get("designId")
  if (!designId) return json({ ok: true, open, entry: null })
  if (!isUuid(designId)) return fail(400, "Desain tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return json({ ok: true, open, entry: null })
  const { data } = await createAdminClient().from(TABLE).select("qty,roster,province_code,city,notified_at")
    .eq("user_id", ctx.user.id).eq("design_id", designId).maybeSingle()
  return json({ ok: true, open, entry: data || null })
}

/** "Kabari saya saat dibuka". Menyimpan ukuran dan tujuan; tidak membuat penawaran, pesanan, atau tagihan. */
export async function handleWaitlistJoin(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!(await allowRate(`waitlist:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu banyak percobaan. Coba lagi nanti.")
  const parsed = await readJson(req, 16384)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  if (Object.keys(input).some(k => !["designId", "qty", "roster", "destination"].includes(k))) return fail(400, "Field tidak dikenal")
  if (artOrdersOpen()) return fail(409, "Pemesanan sudah dibuka. Kamu bisa langsung memesan.", { open: true })
  if (!isUuid(input.designId)) return fail(400, "Desain tidak valid")
  const qty = Number(input.qty)
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_TEAM_QTY) return fail(400, "Isi minimal satu jersey dulu")
  // Halaman tim tidak mengirim ukuran karena daftar pemain sudah ada di timnya.
  let roster: OrderRosterRow[] | null = null
  if (input.roster != null) {
    const r = validateOrderRoster(input.roster, qty)
    if (!r.ok) return fail(400, r.error)
    roster = r.rows
  }
  let destination: { province_code: string; city: string } | null = null
  if (input.destination != null) {
    const d = parseDestination(input.destination)
    if (!d.ok) return fail(400, d.error)
    destination = { province_code: d.destination.province_code, city: d.destination.city }
  }
  const db = createAdminClient()
  const { data: design } = await db.from("merch_designs").select("id,owner_id,art").eq("id", input.designId).maybeSingle()
  if (!design || design.owner_id !== ctx.user.id) return fail(404, "Desain tidak ditemukan")
  if (!design.art) return fail(409, "Desain ini sudah bisa dipesan sekarang")
  const { error } = await db.from(TABLE).upsert({
    user_id: ctx.user.id, design_id: design.id, qty,
    ...(roster ? { roster } : {}), ...(destination || {}),
    notified_at: null, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,design_id" })
  if (error) return fail(503, "Belum bisa didaftarkan. Coba lagi sebentar.")
  return json({ ok: true })
}

export async function waitlistSummary() {
  const { count } = await createAdminClient().from(TABLE).select("id", { count: "exact", head: true }).is("notified_at", null)
  return { open: artOrdersOpen(), waiting: count || 0 }
}

/** Kirim kabar ke yang menunggu, satu notifikasi per orang. Baris diklaim dulu supaya klik ganda tidak mengirim dua kali. */
export async function notifyWaitlist(): Promise<{ ok: true; sent: number } | { ok: false; status: number; error: string }> {
  if (!artOrdersOpen()) return { ok: false, status: 409, error: "Pemesanan studio baru masih ditutup, jadi kabar belum boleh dikirim" }
  const db = createAdminClient()
  let sent = 0
  for (let batch = 0; batch < 20; batch++) {
    const { data: rows, error } = await db.from(TABLE).select("id").is("notified_at", null).order("created_at").limit(200)
    if (error) return { ok: false, status: 503, error: "Daftar tunggu belum bisa dibaca" }
    if (!rows?.length) break
    const { data: claimed, error: ce } = await db.from(TABLE).update({ notified_at: new Date().toISOString() })
      .in("id", rows.map(r => r.id)).is("notified_at", null).select("id,user_id,design_id,roster")
    if (ce) return { ok: false, status: 503, error: "Kabar belum bisa dikirim. Coba lagi." }
    const perUser = new Map((claimed || []).map(r => [r.user_id as string, r]))
    if (!perUser.size) continue
    const { error: ne } = await db.from("notifications").insert([...perUser.values()].map(r => ({
      user_id: r.user_id, type: "merch.orders_open", title: "Jerseymu sudah bisa dipesan",
      body: "Desain dan ukuranmu masih tersimpan. Buka lagi dan selesaikan pesanannya.",
      link: Array.isArray(r.roster) && r.roster.length ? `/merch/studio/${r.design_id}` : "/merch/my", channels_used: ["in_app"], metadata: {},
    })))
    if (ne) {
      await db.from(TABLE).update({ notified_at: null }).in("id", (claimed || []).map(r => r.id))
      return { ok: false, status: 503, error: `Kabar terhenti setelah ${sent} orang. Coba lagi untuk sisanya.` }
    }
    sent += perUser.size
  }
  return { ok: true, sent }
}
