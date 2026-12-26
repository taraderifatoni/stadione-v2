import "server-only"
import { notifyWaitlist, waitlistSummary } from "./art-waitlist"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext, grantRole, hasVendorRole, type SessionContext } from "./roles"
import { PRODUCTS } from "./catalog"
import { partnerDecide, partnerDelayNotice, partnerNegotiationAnswer, partnerNegotiations, sweepDecisions } from "./partner-flow"
import { STANDARD_DAYS } from "./partner-rules"
import { clearHolidayCache, loadSettings } from "./calendar"
import { loadPriceRows, loadPriceTable, clearPriceCache } from "./price-table"
import { DEFAULT_PRICES, RULE_LABELS, sellFromPartner, maxPartnerForList } from "./price-list"
import { mediationQueue, mediationSchedule, mediationDecide, reprintAdvance } from "./mediation"
import { notifyMerch, orderParties } from "./notify"
import { generateProductionPacket, parseAdvanceError, QC_KEYS } from "./production"

const ROLE_VALUES = ["buyer", "vendor_owner", "vendor_operator", "vendor_finance", "admin", "auditor", "creator", "sponsor", "store_owner"]
const VENDOR_ROLES = ["vendor_owner", "vendor_operator", "vendor_finance"]
const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const money = (v: unknown) => {
  const n = Number(v)
  return Number.isSafeInteger(n) ? n : NaN
}

async function getJson(req: Request, max = 16384) {
  const parsed = await readJson(req, max)
  if (!parsed.ok) return parsed
  return { ok: true as const, input: parsed.value as Record<string, unknown> }
}

// ===========================================================================
// Partner (vendor) portal
// ===========================================================================
export async function handlePartner(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  if (req.method === "GET") {
    const { data: owned } = await db.from("merch_vendors").select("*")
      .eq("owner_id", ctx.user.id).order("created_at", { ascending: true })
    const ids = [...new Set([...(ctx.vendorIds || []), ...((owned || []) as any[]).map(v => v.id)])]
    if (!ids.length) {
      return json({ ok: true, vendors: [], vendor: null, services: [], slots: [], offers: [], orders: [] })
    }
    const { data: vendors } = await db.from("merch_vendors").select("*").in("id", ids).order("created_at")
    const vendorId = new URL(req.url).searchParams.get("vendorId")
    const selected = vendorId && ids.includes(vendorId) ? (vendors || []).find((v: any) => v.id === vendorId) : (vendors || [])[0]
    if (!selected) return json({ ok: true, vendors: vendors || [], vendor: null, services: [], slots: [], offers: [], orders: [] })
    const { data: services } = await db.from("merch_vendor_services").select("*").eq("vendor_id", selected.id).order("created_at", { ascending: false })
    const { data: slots } = await db.from("merch_slots").select("*").eq("vendor_id", selected.id).order("valid_until", { ascending: false })
    const { data: offers } = await db.from("merch_vendor_offers").select("*").eq("vendor_id", selected.id).order("created_at", { ascending: false }).limit(50)
    await sweepDecisions()
    const negotiations = await partnerNegotiations(selected.id)
    const { data: fulfillments } = await db.from("merch_fulfillments").select("*").eq("vendor_id", selected.id).order("updated_at", { ascending: false }).limit(100)
    const orderIds = ((fulfillments || []) as any[]).map(f => f.order_id)
    const { data: orders } = orderIds.length
      ? await db.from("merch_orders").select("id,kind,state,total_idr,design_id,team_id,created_at,paid_at,snapshot").in("id", orderIds).order("created_at", { ascending: false })
      : { data: [] as any[] }
    const qcOrderIds = orderIds.slice(0, 100)
    const { data: qc } = qcOrderIds.length
      ? await db.from("merch_qc_checks").select("*").in("order_id", qcOrderIds)
      : { data: [] as any[] }
    const { data: packets } = qcOrderIds.length
      ? await db.from("merch_production_packets").select("order_id,checksum,blocked_reason,generated_at").in("order_id", qcOrderIds)
      : { data: [] as any[] }
    const svcIds = ((services || []) as any[]).map(x => x.id)
    const { data: partnerPrices } = svcIds.length ? await db.from("merch_partner_prices").select("service_id,item,package,price_idr").in("service_id", svcIds) : { data: [] as any[] }
    const { data: myPayouts } = orderIds.length ? await db.from("merch_payouts").select("order_id,amount_idr,status,eligible_at").eq("vendor_id", selected.id).in("order_id", orderIds) : { data: [] as any[] }
    const { data: reprints } = await db.from("merch_reprints").select("id,order_id,status,note,created_at").eq("vendor_id", selected.id).neq("status", "delivered")
    const { markup_pct } = await loadSettings()
    const refPrices = await loadPriceTable()
    return json({
      ok: true, reprints: reprints || [], partnerPrices: partnerPrices || [], payouts: myPayouts || [], markupPct: markup_pct, refPrices,
      vendors: vendors || [], vendor: selected, services: services || [], slots: slots || [],
      offers: offers || [], orders: ((orders || []) as any[]).map(stripPartnerPricing), fulfillments: fulfillments || [], qc: qc || [],
      packets: packets || [], negotiations, myRoles: ctx.grants.filter(g => g.vendor_id === selected.id).map(g => g.role),
    })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`partner:${ctx.user.id}`, 90, 300))) return fail(429, "Terlalu banyak aksi partner")
  const parsed = await getJson(req, 32768)
  if (!parsed.ok) return parsed.response
  const input = parsed.input
  const action = str(input.action, 40)

  if (action === "vendor_create") {
    const slug = str(input.slug, 48).toLowerCase()
    const name = str(input.name, 120)
    if (!/^[a-z0-9-]{3,48}$/.test(slug)) return fail(400, "Slug toko 3-48 huruf kecil/angka/tanda hubung")
    if (name.length < 2) return fail(400, "Nama vendor minimal 2 huruf")
    const city = str(input.city, 80)
    const contact = str(input.contact_email, 120)
    const capacity = Number(input.capacity_per_day ?? 50)
    const lead = Number(input.lead_days ?? 14)
    if (!Number.isInteger(capacity) || capacity < 0 || capacity > 100000) return fail(400, "Kapasitas harian tidak valid")
    if (!Number.isInteger(lead) || lead < 1 || lead > 120) return fail(400, "Estimasi hari 1-120")
    const { data, error } = await db.from("merch_vendors").insert({
      owner_id: ctx.user.id, slug, name, city, contact_email: contact,
      capacity_per_day: capacity, lead_days: lead, status: "pending",
    }).select("*").maybeSingle()
    if (error || !data) return fail(/duplicate|unique/i.test(error?.message || "") ? 409 : 500, /duplicate|unique/i.test(error?.message || "") ? "Slug vendor sudah dipakai" : "Gagal mendaftarkan vendor")
    await grantRole(ctx.user.id, "vendor_owner", data.id, null)
    await audit(ctx.user.id, "vendor_owner", "vendor_create", "merch_vendors", data.id, { slug })
    return json({ ok: true, vendor: data }, 201)
  }

  if (action === "vendor_update") {
    const vendorId = str(input.vendorId, 40)
    if (!isUuid(vendorId)) return fail(400, "Vendor tidak valid")
    const { data: vendor } = await db.from("merch_vendors").select("*").eq("id", vendorId).maybeSingle()
    if (!vendor || !hasVendorRole(ctx.grants, vendorId, ["vendor_owner"])) return fail(403, "Hanya pemilik vendor")
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (input.name !== undefined) { const v = str(input.name, 120); if (v.length < 2) return fail(400, "Nama tidak valid"); patch.name = v }
    if (input.city !== undefined) patch.city = str(input.city, 80)
    if (input.contact_email !== undefined) patch.contact_email = str(input.contact_email, 120)
    if (input.payout_bank_masked !== undefined) patch.payout_bank_masked = str(input.payout_bank_masked, 80)
    if (input.capacity_per_day !== undefined) {
      const c = Number(input.capacity_per_day); if (!Number.isInteger(c) || c < 0 || c > 100000) return fail(400, "Kapasitas tidak valid"); patch.capacity_per_day = c
    }
    if (input.lead_days !== undefined) {
      const d = Number(input.lead_days); if (!Number.isInteger(d) || d < 1 || d > 120) return fail(400, "Estimasi hari tidak valid"); patch.lead_days = d
    }
    if (input.instagram !== undefined) patch.instagram = str(input.instagram, 60).replace(/^@/, "")
    if (input.whatsapp !== undefined) patch.whatsapp = str(input.whatsapp, 30)
    if (input.bio !== undefined) patch.bio = str(input.bio, 400)
    const stdDays = input.standard_days !== undefined ? Number(input.standard_days) : Number(vendor.standard_days || STANDARD_DAYS)
    if (!Number.isInteger(stdDays) || stdDays < 1 || stdDays > 60) return fail(400, "Hari pengerjaan standar 1-60")
    if (input.standard_days !== undefined) patch.standard_days = stdDays
    if (input.rush_min_days !== undefined) {
      if (input.rush_min_days === null || input.rush_min_days === "") patch.rush_min_days = null
      else {
        const r = Number(input.rush_min_days)
        if (!Number.isInteger(r) || r < 1 || r >= stdDays) return fail(400, "Kilat paling cepat harus kurang dari hari standar")
        patch.rush_min_days = r
      }
    }
    const { error } = await db.from("merch_vendors").update(patch).eq("id", vendorId)
    if (error) return fail(500, "Gagal memperbarui vendor")
    return json({ ok: true })
  }
  if (action === "vendor_submit") {
    const vendorId = str(input.vendorId, 40)
    if (!isUuid(vendorId)) return fail(400, "Vendor tidak valid")
    const { data: vendor } = await db.from("merch_vendors").select("*").eq("id", vendorId).maybeSingle()
    if (!vendor || vendor.owner_id !== ctx.user.id) return fail(403, "Hanya pemilik vendor")
    if (!["draft", "rejected", "pending"].includes(vendor.status)) return fail(409, "Status vendor tidak dapat diajukan")
    const { data: profile } = await db.from("merch_vendor_services").select("id").eq("vendor_id", vendorId).limit(1)
    if (!profile?.length) return fail(409, "Tambahkan minimal satu layanan sebelum mengajukan verifikasi")
    await db.from("merch_vendors").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", vendorId)
    await audit(ctx.user.id, "vendor_owner", "vendor_submit", "merch_vendors", vendorId)
    return json({ ok: true, status: "pending" })
  }

  const vendorId = str(input.vendorId, 40)
  if (!isUuid(vendorId)) return fail(400, "Vendor tidak valid")
  const { data: vendor } = await db.from("merch_vendors").select("*").eq("id", vendorId).maybeSingle()
  if (!vendor) return fail(404, "Vendor tidak ditemukan")
  const vendorRole = VENDOR_ROLES.find(r => hasVendorRole(ctx.grants, vendorId, [r])) || null
  if (!vendorRole) return fail(403, "Bukan anggota vendor ini")
  const actorRole = vendorRole

  if (action === "service_create" || action === "service_update") {
    if ((vendorRole === "vendor_finance")) return fail(403, "Peran keuangan tidak dapat mengubah layanan")
    const category = str(input.category, 30)
    if (!(PRODUCTS as readonly string[]).includes(category)) return fail(400, "Kategori produk tidak dikenal")
    const sku = str(input.sku, 32).toUpperCase()
    if (!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(sku)) return fail(400, "SKU 3-32 huruf/angka/tanda hubung")
    const unit = money(input.unit_idr)
    if (!(unit >= 1000 && unit <= 100000000)) return fail(400, "Harga satuan 1.000-100.000.000")
    const moq = Number(input.moq ?? 1)
    if (!Number.isInteger(moq) || moq < 1 || moq > 10000) return fail(400, "MOQ 1-10000")
    const lead = Number(input.lead_days ?? vendor.lead_days ?? 14)
    if (!Number.isInteger(lead) || lead < 1 || lead > 120) return fail(400, "Estimasi hari 1-120")
    let tiers: unknown = []
    if (input.tiers !== undefined) {
      if (!Array.isArray(input.tiers) || input.tiers.length > 12) return fail(400, "Tiers maksimal 12 baris")
      tiers = input.tiers.map((t: any) => {
        const min_qty = Number(t?.min_qty), unit_idr = Number(t?.unit_idr)
        if (!Number.isInteger(min_qty) || min_qty < 2 || min_qty > 10000 || !Number.isInteger(unit_idr) || unit_idr < 1000 || unit_idr > 100000000) {
          throw new Error("tier")
        }
        return { min_qty, unit_idr }
      })
    } else tiers = []
    let profile: Record<string, unknown> = {}
    if (input.production_profile && typeof input.production_profile === "object") {
      const p = input.production_profile as Record<string, unknown>
      const bleed = Number(p.bleed_mm ?? 0), dpi = Number(p.dpi ?? 0)
      if (p.fabric !== undefined) profile.fabric = str(p.fabric, 80)
      if (p.color_profile !== undefined) profile.color_profile = str(p.color_profile, 80)
      if (p.bleed_mm !== undefined) { if (!Number.isFinite(bleed) || bleed < 0 || bleed > 50) return fail(400, "Bleed 0-50 mm"); profile.bleed_mm = bleed }
      if (p.dpi !== undefined) { if (!Number.isFinite(dpi) || dpi < 0 || dpi > 2400) return fail(400, "DPI 0-2400"); profile.dpi = dpi }
      if (p.font_outlined !== undefined) profile.font_outlined = p.font_outlined === true
      if (p.sample_approved !== undefined) profile.sample_approved = p.sample_approved === true
      if (p.qc_checklist !== undefined) {
        if (!Array.isArray(p.qc_checklist) || !p.qc_checklist.every((k: unknown) => typeof k === "string" && (QC_KEYS as readonly string[]).includes(k))) {
          return fail(400, "Checklist QC tidak valid")
        }
        profile.qc_checklist = [...new Set(p.qc_checklist as string[])]
      }
    } else if (action === "service_update" && input.production_profile) profile = input.production_profile as any
    let floor: number | null = null
    if (input.floor_unit_idr !== undefined && input.floor_unit_idr !== null && input.floor_unit_idr !== "") {
      floor = money(input.floor_unit_idr)
      if (!(floor >= 1000 && floor < unit)) return fail(400, "Harga terendah nego harus di bawah harga satuan")
    }
    const row: Record<string, unknown> = {
      vendor_id: vendorId, category, sku, unit_idr: unit, moq, lead_days: lead, tiers, floor_unit_idr: floor,
      production_profile: profile,
      size_chart: input.size_chart && typeof input.size_chart === "object" ? input.size_chart : {},
    }
    if (action === "service_create") {
      row.active = input.active === true
      const { data, error } = await db.from("merch_vendor_services").insert(row).select("*").maybeSingle()
      if (error || !data) return fail(/duplicate|unique/i.test(error?.message || "") ? 409 : 500, /duplicate|unique/i.test(error?.message || "") ? "SKU sudah ada untuk kategori ini" : "Gagal menambah layanan")
      await audit(ctx.user.id, actorRole, "service_create", "merch_vendor_services", data.id, { category, sku })
      return json({ ok: true, service: data }, 201)
    }
    const id = str(input.id, 40)
    if (!isUuid(id)) return fail(400, "Layanan tidak valid")
    const { data: existing } = await db.from("merch_vendor_services").select("*").eq("id", id).eq("vendor_id", vendorId).maybeSingle()
    if (!existing) return fail(404, "Layanan tidak ditemukan")
    delete row.vendor_id
    if (input.active !== undefined) row.active = input.active === true
    const { error } = await db.from("merch_vendor_services").update(row).eq("id", id)
    if (error) return fail(/duplicate|unique/i.test(error.message) ? 409 : 500, "Gagal memperbarui layanan")
    return json({ ok: true })
  }
  if (action === "service_toggle") {
    if (vendorRole === "vendor_finance") return fail(403, "Peran keuangan tidak dapat mengubah layanan")
    const id = str(input.id, 40)
    if (!isUuid(id)) return fail(400, "Layanan tidak valid")
    const { data: svc } = await db.from("merch_vendor_services").select("*").eq("id", id).eq("vendor_id", vendorId).maybeSingle()
    if (!svc) return fail(404, "Layanan tidak ditemukan")
    const { error } = await db.from("merch_vendor_services").update({ active: !svc.active }).eq("id", id)
    if (error) return fail(500, "Gagal mengubah status layanan")
    return json({ ok: true, active: !svc.active })
  }
  if (action === "slot_create") {
    if (vendorRole === "vendor_finance") return fail(403, "Peran keuangan tidak dapat mengubah kapasitas")
    const serviceId = str(input.serviceId, 40)
    if (!isUuid(serviceId)) return fail(400, "Layanan tidak valid")
    const { data: svc } = await db.from("merch_vendor_services").select("*").eq("id", serviceId).eq("vendor_id", vendorId).maybeSingle()
    if (!svc) return fail(404, "Layanan tidak ditemukan")
    const qty = Number(input.remaining ?? 0)
    if (!Number.isInteger(qty) || qty < 0 || qty > 1000000) return fail(400, "Kapasitas tidak valid")
    const moq = Number(input.moq ?? svc.moq)
    if (!Number.isInteger(moq) || moq < 1 || moq > 10000) return fail(400, "MOQ tidak valid")
    const validUntil = new Date(String(input.valid_until || ""))
    if (!Number.isFinite(validUntil.getTime()) || validUntil.getTime() <= Date.now()) return fail(400, "Tanggal berlaku harus di masa depan")
    const { data, error } = await db.from("merch_slots").insert({
      vendor_id: vendorId, service_id: svc.id, sku: svc.sku, unit_idr: svc.unit_idr,
      moq, remaining: qty, valid_until: validUntil.toISOString(), active: true,
      label: str(input.label, 80),
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal menambah slot kapasitas")
    await audit(ctx.user.id, actorRole, "slot_create", "merch_slots", data.id, { remaining: qty })
    return json({ ok: true, slot: data }, 201)
  }
  if (action === "slot_toggle") {
    if (vendorRole === "vendor_finance") return fail(403, "Peran keuangan tidak dapat mengubah kapasitas")
    const id = str(input.id, 40)
    if (!isUuid(id)) return fail(400, "Slot tidak valid")
    const { data: slot } = await db.from("merch_slots").select("*").eq("id", id).eq("vendor_id", vendorId).maybeSingle()
    if (!slot) return fail(404, "Slot tidak ditemukan")
    const { error } = await db.from("merch_slots").update({ active: !slot.active }).eq("id", id)
    if (error) return fail(500, "Gagal mengubah slot")
    return json({ ok: true, active: !slot.active })
  }
  if (action === "offer_create") {
    if (vendorRole === "vendor_finance") return fail(403, "Peran keuangan tidak dapat membuat penawaran")
    if (vendor.status !== "verified") return fail(409, "Vendor harus terverifikasi")
    const product = str(input.product, 30)
    if (!(PRODUCTS as readonly string[]).includes(product)) return fail(400, "Kategori tidak dikenal")
    const qty = Number(input.qty), unit = money(input.unit_idr), lead = Number(input.lead_days ?? 14)
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) return fail(400, "Jumlah 1-10000")
    if (!(unit > 0 && unit <= 100000000)) return fail(400, "Harga tidak valid")
    if (!Number.isInteger(lead) || lead < 1 || lead > 120) return fail(400, "Estimasi hari tidak valid")
    const valid = new Date(String(input.valid_until || ""))
    if (!Number.isFinite(valid.getTime()) || valid.getTime() <= Date.now()) return fail(400, "Berlaku harus di masa depan")
    const { data, error } = await db.from("merch_vendor_offers").insert({
      vendor_id: vendorId, product, qty, unit_idr: unit, lead_days: lead,
      valid_until: valid.toISOString(), note: str(input.note, 300), created_by: ctx.user.id,
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal membuat penawaran")
    await audit(ctx.user.id, actorRole, "offer_create", "merch_vendor_offers", data.id, { product, qty, unit })
    return json({ ok: true, offer: data }, 201)
  }
  if (action === "offer_status") {
    const id = str(input.id, 40)
    const status = str(input.status, 20)
    if (!isUuid(id) || !["accepted", "withdrawn", "expired"].includes(status)) return fail(400, "Status penawaran tidak valid")
    const { data: offer } = await db.from("merch_vendor_offers").select("*").eq("id", id).eq("vendor_id", vendorId).maybeSingle()
    if (!offer) return fail(404, "Penawaran tidak ditemukan")
    if (offer.status !== "open") return fail(409, "Penawaran tidak aktif")
    const { error } = await db.from("merch_vendor_offers").update({ status }).eq("id", id)
    if (error) return fail(500, "Gagal memperbarui penawaran")
    await audit(ctx.user.id, actorRole, "offer_status", "merch_vendor_offers", id, { status })
    return json({ ok: true, status })
  }
  if (action === "proof_attach") {
    const orderId = str(input.orderId, 40), assetId = str(input.assetId, 40)
    if (!isUuid(orderId) || !isUuid(assetId)) return fail(400, "Data proof tidak valid")
    const { data: f } = await db.from("merch_fulfillments").select("*").eq("order_id", orderId).maybeSingle()
    if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan vendor tidak ditemukan")
    const { data: asset } = await db.from("merch_assets").select("id,owner_id,kind").eq("id", assetId).maybeSingle()
    if (!asset || asset.owner_id !== ctx.user.id || asset.kind !== "proof_image") return fail(403, "Aset proof tidak tersedia")
    const { error } = await db.from("merch_fulfillments")
      .update({ proof_asset_id: asset.id, updated_at: new Date().toISOString() }).eq("order_id", orderId)
    if (error) return fail(500, "Gagal melampirkan proof")
    await audit(ctx.user.id, actorRole, "proof_attach", "merch_orders", orderId, { asset_id: asset.id })
    return json({ ok: true })
  }
  if (action === "production_packet") {
    const orderId = str(input.orderId, 40)
    if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
    const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", orderId).maybeSingle()
    if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan vendor tidak ditemukan")
    const packet = await generateProductionPacket(orderId, ctx.user.id)
    if (!packet.ok) return fail(packet.status, packet.error)
    return json({ ok: true, checksum: packet.checksum, blocked_reason: packet.blocked_reason })
  }
  if (action === "qc_set") {
    if (vendorRole === "vendor_finance") return fail(403, "Peran keuangan tidak dapat mengisi QC")
    const orderId = str(input.orderId, 40), key = str(input.check_key, 30), passed = input.passed === true
    if (!isUuid(orderId) || !(QC_KEYS as readonly string[]).includes(key)) return fail(400, "Pemeriksaan QC tidak valid")
    const { data: f } = await db.from("merch_fulfillments").select("*").eq("order_id", orderId).maybeSingle()
    if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan vendor tidak ditemukan")
    if (f.production_state !== "qc") return fail(409, "Pemeriksaan QC hanya saat tahap QC")
    const { error } = await db.from("merch_qc_checks").upsert({
      order_id: orderId, check_key: key, passed, note: str(input.note, 200),
      checked_by: ctx.user.id, checked_at: new Date().toISOString(),
    }, { onConflict: "order_id,check_key" })
    if (error) return fail(500, "Gagal menyimpan pemeriksaan QC")
    await audit(ctx.user.id, actorRole, "qc_set", "merch_orders", orderId, { key, passed })
    return json({ ok: true })
  }
  if (action === "advance") {
    const orderId = str(input.orderId, 40), to = str(input.to, 30)
    if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
    if (!["in_production", "qc", "qc_failed", "shipped", "delivered"].includes(to)) return fail(400, "Tahap produksi tidak dikenal")
    if (vendorRole === "vendor_finance" && !["shipped", "delivered"].includes(to)) return fail(403, "Peran keuangan hanya dapat mengirim/menandai diterima")
    const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", orderId).maybeSingle()
    if (!f || f.vendor_id !== vendorId) return fail(404, "Pesanan vendor tidak ditemukan")
    const { data, error } = await db.rpc("merch_advance", {
      p_order: orderId, p_to: to, p_actor: ctx.user.id, p_actor_role: actorRole,
      p_note: str(input.note, 300), p_carrier: str(input.carrier, 80), p_tracking: str(input.tracking, 80),
    })
    if (error) return fail(/forbidden/.test(error.message) ? 403 : /missing|not found/.test(error.message) ? 404 : 409, parseAdvanceError(error.message))
    return json({ ok: true, state: data })
  }
  if (action === "decide") {
    if (!["vendor_owner", "vendor_operator"].includes(vendorRole)) return fail(403, "Hanya pemilik atau operator yang dapat menjawab pesanan")
    return partnerDecide(ctx, vendorId, input)
  }
  if (action === "price_set") {
    if (!["vendor_owner", "vendor_operator"].includes(vendorRole)) return fail(403, "Hanya pemilik atau operator yang dapat mengubah harga")
    const serviceId = str(input.serviceId, 40), item = str(input.item, 20), pkg = str(input.package, 20)
    if (!isUuid(serviceId) || !["atasan", "setelan", "jaket", "jogger", "hoodie"].includes(item) || !["ekonomis", "standar", "premium"].includes(pkg)) return fail(400, "Data harga tidak valid")
    const { data: sv } = await db.from("merch_vendor_services").select("id").eq("id", serviceId).eq("vendor_id", vendorId).maybeSingle()
    if (!sv) return fail(404, "Layanan tidak ditemukan")
    if (input.priceIdr == null || input.priceIdr === "") {
      await db.from("merch_partner_prices").delete().eq("service_id", serviceId).eq("item", item).eq("package", pkg)
      return json({ ok: true })
    }
    const price = Number(input.priceIdr)
    if (!Number.isInteger(price) || price < 1000 || price > 100_000_000) return fail(400, "Harga tidak valid")
    const { error } = await db.from("merch_partner_prices").upsert({ service_id: serviceId, item, package: pkg, price_idr: price, updated_by: ctx.user.id, updated_at: new Date().toISOString() })
    if (error) return fail(500, "Gagal menyimpan harga")
    await audit(ctx.user.id, "vendor", "price_set", "merch_vendor_services", serviceId, { item, package: pkg, price })
    return json({ ok: true })
  }
  if (action === "reprint_advance") {
    const r = await reprintAdvance({ userId: ctx.user.id, vendorIds: [vendorId] }, str(input.id, 40), str(input.to, 20))
    if (!r.ok) return fail(r.status, r.error)
    return json({ ok: true })
  }
  if (action === "nego_answer") return partnerNegotiationAnswer(ctx, vendorId, input)
  if (action === "delay_notice") return partnerDelayNotice(ctx, vendorId, input)
  return fail(400, "Aksi partner tidak dikenal")
}

// ===========================================================================
// Admin console
// ===========================================================================
export async function handleAdmin(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!ctx.isAdmin && !ctx.isAuditor) return fail(403, "Khusus admin Merch")
  const db = createAdminClient()
  if (req.method === "GET") {
    const [
      vendors, services, sponsors, proposals, licenses, designs, stores, storeProducts,
      refunds, disputes, roles, orders, packets, queue, auditLog, payouts, commissions, teams,
    ] = await Promise.all([
      db.from("merch_vendors").select("id,owner_id,slug,name,city,contact_email,status,capacity_per_day,lead_days,rating,qc_pass_rate,created_at").order("created_at", { ascending: false }).limit(100),
      db.from("merch_vendor_services").select("id,vendor_id,category,sku,unit_idr,moq,lead_days,production_profile,active").order("created_at", { ascending: false }).limit(200),
      db.from("merch_sponsors").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_sponsor_proposals").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_design_licenses").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_designs").select("id,owner_id,name,product,template,revision,status").order("updated_at", { ascending: false }).limit(200),
      db.from("merch_stores").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_store_products").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("merch_refunds").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_disputes").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_roles").select("id,user_id,role,vendor_id,created_at").order("created_at", { ascending: false }).limit(200),
      db.from("merch_orders").select("id,kind,state,total_idr,refunded_idr,sponsor_idr,invoice,buyer_id,created_at,paid_at").order("created_at", { ascending: false }).limit(100),
      db.from("merch_production_packets").select("order_id,checksum,blocked_reason,generated_at").order("generated_at", { ascending: false }).limit(100),
      db.from("merch_reconcile_queue").select("*").order("updated_at", { ascending: false }).limit(50),
      db.from("merch_audit").select("*").order("created_at", { ascending: false }).limit(120),
      db.from("merch_payouts").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_commissions").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("merch_teams").select("id,owner_id,name,locked,payer_mode,target_qty,created_at").order("created_at", { ascending: false }).limit(50),
    ])
    const orderIds = ((orders.data || []) as any[]).map(o => o.id)
    const { data: parts } = orderIds.length
      ? await db.from("merch_order_parts").select("id,order_id,part_key,payer_label,amount_idr,status,paid_at,invoice").in("order_id", orderIds)
      : { data: [] as any[] }
    const artOrders = await waitlistSummary()
    await sweepDecisions().catch(() => null)
    const [{ data: csRows }, { data: holidays }, { data: ruleSettings }] = await Promise.all([
      db.from("merch_fulfillments").select("order_id,vendor_id,decision,decline_reason,decision_due_at,cs_flagged_at,buyer_choice_sent_at,buyer_choice,suggested_slot,promised_days")
        .in("decision", ["declined", "expired"]).order("cs_flagged_at", { ascending: true }).limit(100),
      db.from("merch_holidays").select("*").order("day", { ascending: true }).limit(400),
      db.from("merch_settings").select("*").order("key"),
    ])
    const metrics = {
      orders: (orders.data || []).length,
      paid_orders: (orders.data || []).filter((o: any) => o.state === "paid").length,
      refunded_orders: (orders.data || []).filter((o: any) => o.state === "refunded").length,
      gross_paid_idr: (orders.data || []).filter((o: any) => ["paid", "refunded"].includes(o.state)).reduce((s: number, o: any) => s + Number(o.total_idr), 0),
      refunded_idr: (orders.data || []).reduce((s: number, o: any) => s + Number(o.refunded_idr || 0), 0),
      vendors_pending: (vendors.data || []).filter((v: any) => v.status === "pending").length,
      proposals_pending: (proposals.data || []).filter((p: any) => p.status === "submitted").length,
      refunds_requested: (refunds.data || []).filter((r: any) => r.status === "requested").length,
      disputes_open: (disputes.data || []).filter((d: any) => d.status === "open").length,
      reconcile_open: (queue.data || []).filter((q: any) => q.status !== "done").length,
    }
    return json({
      ok: true, viewer: { isAdmin: ctx.isAdmin, isAuditor: ctx.isAuditor, email: ctx.user.email }, metrics, artOrders,
      csQueue: csRows || [], mediations: await mediationQueue(), priceWarnings: await priceWarnings(), priceRules: (await loadPriceRows()).rows, holidays: holidays || [], ruleSettings: ruleSettings || [],
      vendors: vendors.data || [], services: services.data || [], sponsors: sponsors.data || [],
      proposals: proposals.data || [], licenses: licenses.data || [], designs: designs.data || [],
      stores: stores.data || [], storeProducts: storeProducts.data || [], refunds: refunds.data || [],
      disputes: disputes.data || [], roles: roles.data || [], orders: orders.data || [], parts: parts || [],
      packets: packets.data || [], queue: queue.data || [], auditLog: auditLog.data || [],
      payouts: payouts.data || [], commissions: commissions.data || [], teams: teams.data || [],
    })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!ctx.isAdmin) return fail(403, "Hanya admin yang dapat mengubah data")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`admin:${ctx.user.id}`, 120, 300))) return fail(429, "Terlalu banyak aksi admin")
  const parsed = await getJson(req, 16384)
  if (!parsed.ok) return parsed.response
  const input = parsed.input
  const action = str(input.action, 40)
  const now = new Date().toISOString()
  const auditAdmin = (a: string, entity: string, id: string, detail: Record<string, unknown> = {}) =>
    audit(ctx.user.id, "admin", a, entity, id, detail)

  if (action === "art_waitlist_notify") {
    const r = await notifyWaitlist()
    if (!r.ok) return fail(r.status, r.error)
    await auditAdmin("art_waitlist_notify", "merch_order_waitlist", ctx.user.id, { sent: r.sent })
    return json({ ok: true, sent: r.sent })
  }
  if (action === "vendor_verify") {
    const id = str(input.vendorId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["verified", "rejected", "suspended"].includes(decision)) return fail(400, "Keputusan vendor tidak valid")
    const { data: v } = await db.from("merch_vendors").select("id,status").eq("id", id).maybeSingle()
    if (!v) return fail(404, "Vendor tidak ditemukan")
    const patch: Record<string, unknown> = { status: decision, updated_at: now }
    if (decision === "verified") { patch.verified_at = now; patch.verified_by = ctx.user.id }
    const { error } = await db.from("merch_vendors").update(patch).eq("id", id)
    if (error) return fail(500, "Gagal memperbarui vendor")
    await auditAdmin("vendor_" + decision, "merch_vendors", id, { previous: v.status })
    return json({ ok: true, status: decision })
  }
  if (action === "sponsor_review") {
    const id = str(input.sponsorId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["approved", "rejected", "suspended"].includes(decision)) return fail(400, "Keputusan sponsor tidak valid")
    const { data: s } = await db.from("merch_sponsors").select("id,status,owner_id").eq("id", id).maybeSingle()
    if (!s) return fail(404, "Sponsor tidak ditemukan")
    const { error } = await db.from("merch_sponsors").update({ status: decision }).eq("id", id)
    if (error) return fail(500, "Gagal memperbarui sponsor")
    if (decision === "approved" && s.owner_id) await grantRole(s.owner_id, "sponsor", null, ctx.user.id)
    await auditAdmin("sponsor_" + decision, "merch_sponsors", id)
    return json({ ok: true, status: decision })
  }
  if (action === "proposal_review") {
    const id = str(input.proposalId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["approved", "rejected"].includes(decision)) return fail(400, "Keputusan proposal tidak valid")
    const { data: p } = await db.from("merch_sponsor_proposals").select("*").eq("id", id).maybeSingle()
    if (!p) return fail(404, "Proposal tidak ditemukan")
    if (p.status !== "submitted") return fail(409, "Proposal sudah diputuskan")
    const { error } = await db.from("merch_sponsor_proposals").update({
      status: decision, reviewed_by: ctx.user.id, reviewed_at: now,
    }).eq("id", id)
    if (error) return fail(500, "Gagal memperbarui proposal")
    await auditAdmin("proposal_" + decision, "merch_sponsor_proposals", id, { subsidy_idr: p.subsidy_idr })
    return json({ ok: true, status: decision })
  }
  if (action === "license_review") {
    const designId = str(input.designId, 40), decision = str(input.decision, 20)
    if (!isUuid(designId) || !["approved", "rejected"].includes(decision)) return fail(400, "Keputusan lisensi tidak valid")
    const { data: lic } = await db.from("merch_design_licenses").select("*").eq("design_id", designId).maybeSingle()
    if (!lic) return fail(404, "Lisensi tidak ditemukan")
    const { error } = await db.from("merch_design_licenses").update({
      status: decision, reviewed_by: ctx.user.id, reviewed_at: now, note: str(input.note, 300),
    }).eq("design_id", designId)
    if (error) return fail(500, "Gagal memperbarui lisensi")
    await auditAdmin("license_" + decision, "merch_design_licenses", designId)
    return json({ ok: true, status: decision })
  }
  if (action === "store_moderate") {
    const id = str(input.storeId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["approved", "rejected"].includes(decision)) return fail(400, "Keputusan toko tidak valid")
    const { data: st } = await db.from("merch_stores").select("*").eq("id", id).maybeSingle()
    if (!st) return fail(404, "Toko tidak ditemukan")
    const { error } = await db.from("merch_stores").update({
      moderation: decision, published: decision === "approved" ? st.published : false, updated_at: now,
    }).eq("id", id)
    if (error) return fail(500, "Gagal memoderasi toko")
    await auditAdmin("store_" + decision, "merch_stores", id)
    return json({ ok: true, moderation: decision })
  }
  if (action === "product_moderate") {
    const id = str(input.storeProductId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["approved", "rejected"].includes(decision)) return fail(400, "Keputusan produk tidak valid")
    const { data: sp } = await db.from("merch_store_products").select("*").eq("id", id).maybeSingle()
    if (!sp) return fail(404, "Produk toko tidak ditemukan")
    const { error } = await db.from("merch_store_products").update({ moderation: decision }).eq("id", id)
    if (error) return fail(500, "Gagal memoderasi produk")
    await auditAdmin("product_" + decision, "merch_store_products", id)
    return json({ ok: true, moderation: decision })
  }
  if (action === "refund_decide") {
    const id = str(input.refundId, 40), decision = str(input.decision, 20)
    if (!isUuid(id) || !["approve", "reject"].includes(decision)) return fail(400, "Keputusan refund tidak valid")
    const { data: r } = await db.from("merch_refunds").select("*").eq("id", id).maybeSingle()
    if (!r) return fail(404, "Refund tidak ditemukan")
    if (r.status !== "requested") return fail(409, "Refund sudah diputuskan")
    if (decision === "reject") {
      const { error } = await db.from("merch_refunds").update({
        status: "rejected", decided_by: ctx.user.id, decided_at: now, decision_note: str(input.note, 300),
      }).eq("id", id).eq("status", "requested")
      if (error) return fail(500, "Gagal menolak refund")
      await auditAdmin("refund_reject", "merch_refunds", id)
      return json({ ok: true, status: "rejected" })
    }
    const { data: marked, error: me } = await db.from("merch_refunds").update({
      status: "approved", decided_by: ctx.user.id, decided_at: now, decision_note: str(input.note, 300),
    }).eq("id", id).eq("status", "requested").select("id").maybeSingle()
    if (me || !marked) return fail(409, "Refund sudah diputuskan")
    const { error } = await db.rpc("merch_refund_apply", { p_refund: id, p_admin: ctx.user.id })
    if (error) return fail(409, error.message || "Refund tidak dapat diterapkan")
    return json({ ok: true, status: "processed" })
  }
  if (action === "dispute_close") {
    const id = str(input.disputeId, 40), status = str(input.decision, 20)
    if (!isUuid(id) || !["resolved", "rejected"].includes(status)) return fail(400, "Keputusan sengketa tidak valid")
    const { error } = await db.rpc("merch_dispute_close", {
      p_dispute: id, p_admin: ctx.user.id, p_status: status, p_resolution: str(input.resolution, 500),
    })
    if (error) return fail(/not open/.test(error.message) ? 409 : 500, "Gagal menutup sengketa")
    return json({ ok: true, status })
  }
  if (action === "role_grant") {
    const userId = str(input.userId, 40), role = str(input.role, 30), vendorId = input.vendorId ? str(input.vendorId, 40) : null
    if (!isUuid(userId) || !ROLE_VALUES.includes(role)) return fail(400, "Data peran tidak valid")
    if (VENDOR_ROLES.includes(role) !== !!vendorId) return fail(400, "Peran vendor memerlukan vendorId")
    if (vendorId && !isUuid(vendorId)) return fail(400, "Vendor tidak valid")
    if (role === "admin" && !ctx.isAdmin) return fail(403, "Hanya admin")
    const ok = await grantRole(userId, role, vendorId, ctx.user.id)
    if (!ok) return fail(409, "Peran sudah ada atau gagal disimpan")
    await auditAdmin("role_grant", "merch_roles", userId, { role, vendorId })
    return json({ ok: true })
  }
  if (action === "role_revoke") {
    const id = str(input.roleId, 40)
    if (!isUuid(id)) return fail(400, "Role tidak valid")
    const { data: role } = await db.from("merch_roles").select("*").eq("id", id).maybeSingle()
    if (!role) return fail(404, "Peran tidak ditemukan")
    await db.from("merch_roles").delete().eq("id", id)
    await auditAdmin("role_revoke", "merch_roles", id, { user_id: role.user_id, role: role.role })
    return json({ ok: true })
  }
  if (action === "packet_regen") {
    const orderId = str(input.orderId, 40)
    if (!isUuid(orderId)) return fail(400, "Pesanan tidak valid")
    const packet = await generateProductionPacket(orderId, ctx.user.id)
    if (!packet.ok) return fail(packet.status, packet.error)
    return json({ ok: true, checksum: packet.checksum, blocked_reason: packet.blocked_reason })
  }
  if (action === "cs_send_choice") {
    const id = str(input.orderId, 40)
    if (!isUuid(id)) return fail(400, "Pesanan tidak valid")
    const { error } = await db.rpc("merch_cs_send_choice", { p_order: id, p_admin: ctx.user.id })
    if (error) return fail(409, "Pesanan ini tidak sedang menunggu tindak lanjut")
    const { buyer } = await orderParties(id)
    if (buyer) await notifyMerch([buyer], "merch.cs_choice", "Mohon maaf, ada kabar soal pesananmu", "Pilih menunggu 1x24 jam atau uang kembali penuh.", `/merch/orders/${id}`, `csc:${id}`)
    return json({ ok: true })
  }
  if (action === "mediation_schedule") {
    const r = await mediationSchedule(ctx.user.id, str(input.id, 40), str(input.url, 300))
    if (!r.ok) return fail(r.status, r.error)
    return json({ ok: true, emailed: r.emailed, total: r.total })
  }
  if (action === "price_update") {
    const code = str(input.code, 60), amount = Number(input.amount)
    if (!(code in DEFAULT_PRICES)) return fail(400, "Kode harga tidak dikenal")
    if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) return fail(400, "Angka tidak valid")
    const { error } = await db.from("merch_price_rules").upsert({
      code, label: RULE_LABELS[code] || code, amount_idr: amount, effective_from: new Date().toISOString().slice(0, 10), updated_by: ctx.user.id, updated_at: new Date().toISOString(),
    })
    if (error) return fail(500, "Gagal menyimpan harga")
    clearPriceCache()
    await auditAdmin("price_update", "merch_price_rules", code, { amount })
    return json({ ok: true })
  }
  if (action === "mediation_decide") {
    const r = await mediationDecide(ctx.user.id, str(input.id, 40), str(input.outcome, 20), str(input.note, 500))
    if (!r.ok) return fail(r.status, r.error)
    return json({ ok: true })
  }
  if (action === "reassign_apply") {
    const id = str(input.orderId, 40)
    if (!isUuid(id)) return fail(400, "Pesanan tidak valid")
    const { data: f } = await db.from("merch_fulfillments").select("suggested_slot").eq("order_id", id).maybeSingle()
    if (!f?.suggested_slot) return fail(409, "Belum ada saran mitra untuk pesanan ini")
    const { error } = await db.rpc("merch_reassign", { p_order: id, p_new_slot: f.suggested_slot, p_actor: ctx.user.id })
    if (error) return fail(409, "Mitra yang disarankan sudah tidak tersedia")
    await auditAdmin("reassign_apply", "merch_orders", id)
    return json({ ok: true })
  }
  if (action === "holiday_add") {
    const day = str(input.day, 10), name = str(input.name, 80)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return fail(400, "Tanggal tidak valid")
    const kind = ["libur_nasional", "cuti_bersama", "lainnya"].includes(str(input.kind, 20)) ? str(input.kind, 20) : "lainnya"
    const { error } = await db.from("merch_holidays").upsert({ day, name, kind }, { onConflict: "day" })
    if (error) return fail(500, "Gagal menyimpan tanggal libur")
    clearHolidayCache()
    await auditAdmin("holiday_add", "merch_holidays", day, { name })
    return json({ ok: true })
  }
  if (action === "holiday_remove") {
    const day = str(input.day, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail(400, "Tanggal tidak valid")
    await db.from("merch_holidays").delete().eq("day", day)
    clearHolidayCache()
    await auditAdmin("holiday_remove", "merch_holidays", day)
    return json({ ok: true })
  }
  if (action === "setting_update") {
    const key = str(input.key, 40), v = Number(input.value)
    if (!["followup_free_days", "followup_surcharge_pct", "late_pct_per_day", "late_max_pct", "markup_pct"].includes(key)) return fail(400, "Pengaturan tidak dikenal")
    if (!Number.isFinite(v) || v < 0 || v > 100) return fail(400, "Nilai 0 sampai 100")
    const { error } = await db.from("merch_settings").update({ value_num: v }).eq("key", key)
    if (error) return fail(500, "Gagal menyimpan pengaturan")
    await auditAdmin("setting_update", "merch_settings", key, { value: v })
    return json({ ok: true })
  }
  if (action === "payout_pay") {
    const id = str(input.payoutId, 40)
    if (!isUuid(id)) return fail(400, "Payout tidak valid")
    const { data: p } = await db.from("merch_payouts").select("*").eq("id", id).maybeSingle()
    if (!p) return fail(404, "Payout tidak ditemukan")
    if (p.status !== "pending") return fail(409, "Payout tertahan atau sudah dibayar")
    if (!p.eligible_at || new Date(p.eligible_at).getTime() > Date.now()) {
      return fail(409, "Dana mitra baru bisa dicairkan 3 hari setelah barang diterima pembeli")
    }
    const { error } = await db.from("merch_payouts").update({ status: "paid", paid_at: now }).eq("id", id).eq("status", "pending")
    if (error) return fail(500, "Gagal menandai payout")
    await auditAdmin("payout_paid", "merch_payouts", id, { amount_idr: p.amount_idr })
    return json({ ok: true })
  }
  if (action === "expire_stale") {
    const { data, error } = await db.rpc("merch_expire_stale", {})
    if (error) return fail(500, "Gagal membersihkan penawaran kedaluwarsa")
    await auditAdmin("expire_stale", "merch_orders", "", { count: data })
    return json({ ok: true, count: Number(data) || 0 })
  }
  if (action === "retention_purge") {
    const days = Number(input.days ?? 90)
    if (!Number.isInteger(days) || days < 1 || days > 3650) return fail(400, "Hari retensi tidak valid")
    const { data, error } = await db.rpc("merch_retention_purge", { p_days: days })
    if (error) return fail(500, "Gagal menjalankan retensi")
    await auditAdmin("retention_purge", "merch_audit", "", { days, removed: data })
    return json({ ok: true, removed: Number(data) || 0 })
  }
  return fail(400, "Aksi admin tidak dikenal")
}

// ===========================================================================
// Creator hub
// ===========================================================================
export async function handleCreator(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  if (req.method === "GET") {
    const [{ data: designs }, { data: licenses }, { data: commissions }] = await Promise.all([
      db.from("merch_designs").select("id,name,product,template,revision,status,updated_at,colors,font,collar,sleeve,name_text,number_text,position,art").eq("owner_id", ctx.user.id).order("updated_at", { ascending: false }).limit(100),
      db.from("merch_design_licenses").select("*").eq("creator_id", ctx.user.id).order("created_at", { ascending: false }).limit(100),
      db.from("merch_commissions").select("*").eq("beneficiary_id", ctx.user.id).order("created_at", { ascending: false }).limit(100),
    ])
    const royaltyTotal = (commissions || []).filter((c: any) => c.kind === "creator_royalty").reduce((s: number, c: any) => s + Number(c.amount_idr || 0), 0)
    return json({ ok: true, designs: designs || [], licenses: licenses || [], commissions: commissions || [], royaltyTotal })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`creator:${ctx.user.id}`, 30, 300))) return fail(429, "Terlalu banyak aksi kreator")
  const parsed = await getJson(req)
  if (!parsed.ok) return parsed.response
  const input = parsed.input
  if (str(input.action, 40) !== "license_submit") return fail(400, "Aksi kreator tidak dikenal")
  const designId = str(input.designId, 40)
  if (!isUuid(designId)) return fail(400, "Desain tidak valid")
  if (input.rights_attested !== true) return fail(400, "Konfirmasi hak cipta desain diperlukan")
  const royalty = Number(input.royalty_pct ?? 5)
  if (!Number.isFinite(royalty) || royalty < 0 || royalty > 25) return fail(400, "Royalti 0-25%")
  const { data: design } = await db.from("merch_designs").select("*").eq("id", designId).maybeSingle()
  if (!design || design.owner_id !== ctx.user.id) return fail(404, "Desain tidak ditemukan")
  const { data: existing } = await db.from("merch_design_licenses").select("*").eq("design_id", designId).maybeSingle()
  if (existing && existing.status === "approved") return fail(409, "Lisensi sudah disetujui")
  const row = {
    design_id: designId, creator_id: ctx.user.id, royalty_pct: royalty,
    rights_attested: true, status: "pending", note: str(input.note, 300),
    reviewed_by: null, reviewed_at: null,
  }
  const { error } = existing
    ? await db.from("merch_design_licenses").update(row).eq("design_id", designId)
    : await db.from("merch_design_licenses").insert(row)
  if (error) return fail(500, "Gagal mengajukan lisensi")
  await grantRole(ctx.user.id, "creator", null, null)
  await audit(ctx.user.id, "creator", "license_submit", "merch_design_licenses", designId, { royalty_pct: royalty })
  return json({ ok: true, status: "pending" })
}

// ===========================================================================
// Sponsor portal
// ===========================================================================
export async function handleSponsor(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  if (req.method === "GET") {
    const { data: sponsors } = await db.from("merch_sponsors").select("*").eq("owner_id", ctx.user.id).order("created_at", { ascending: false })
    const sponsorIds = (sponsors || []).map((s: any) => s.id)
    const { data: proposals } = sponsorIds.length
      ? await db.from("merch_sponsor_proposals").select("*").in("sponsor_id", sponsorIds).order("created_at", { ascending: false })
      : { data: [] as any[] }
    const orderIds = (proposals || []).map((p: any) => p.order_id).filter(Boolean)
    const { data: orders } = orderIds.length
      ? await db.from("merch_orders").select("id,state,total_idr,sponsor_idr,created_at,paid_at,invoice").in("id", orderIds)
      : { data: [] as any[] }
    const { data: teams } = await db.from("merch_teams").select("id,name,locked,target_qty,product").order("created_at", { ascending: false }).limit(100)
    const { data: parts } = orderIds.length
      ? await db.from("merch_order_parts").select("id,order_id,part_key,payer_label,amount_idr,status,payer_user_id,checkout_url").in("order_id", orderIds)
      : { data: [] as any[] }
    return json({
      ok: true, sponsors: sponsors || [], proposals: proposals || [], orders: orders || [],
      teams: teams || [], parts: (parts || []).filter((p: any) => p.payer_user_id === ctx.user.id),
    })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`sponsor:${ctx.user.id}`, 40, 300))) return fail(429, "Terlalu banyak aksi sponsor")
  const parsed = await getJson(req)
  if (!parsed.ok) return parsed.response
  const input = parsed.input
  const action = str(input.action, 40)
  if (action === "sponsor_create") {
    const org = str(input.org_name, 120)
    if (org.length < 2) return fail(400, "Nama organisasi minimal 2 huruf")
    const { data: existing } = await db.from("merch_sponsors").select("id").eq("owner_id", ctx.user.id).limit(1)
    if (existing?.length) return fail(409, "Akun ini sudah memiliki profil sponsor")
    const { data, error } = await db.from("merch_sponsors").insert({
      owner_id: ctx.user.id, org_name: org, status: "pending",
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal membuat profil sponsor")
    await grantRole(ctx.user.id, "sponsor", null, null)
    await audit(ctx.user.id, "sponsor", "sponsor_create", "merch_sponsors", data.id, { org_name: org })
    return json({ ok: true, sponsor: data }, 201)
  }
  const sponsorId = str(input.sponsorId, 40)
  if (!isUuid(sponsorId)) return fail(400, "Sponsor tidak valid")
  const { data: sponsor } = await db.from("merch_sponsors").select("*").eq("id", sponsorId).maybeSingle()
  if (!sponsor || sponsor.owner_id !== ctx.user.id) return fail(404, "Sponsor tidak ditemukan")
  if (action === "proposal_create") {
    if (sponsor.status !== "approved") return fail(409, "Sponsor belum disetujui admin")
    const placement = str(input.placement, 20)
    if (!["Dada", "Punggung", "Depan", "Samping"].includes(placement)) return fail(400, "Posisi sponsor tidak valid")
    const subsidy = money(input.subsidy_idr)
    if (!(subsidy >= 50000 && subsidy <= 50000000)) return fail(400, "Subsidi 50.000-50.000.000")
    const teamId = input.teamId ? str(input.teamId, 40) : null
    if (teamId) {
      if (!isUuid(teamId)) return fail(400, "Tim tidak valid")
      const { data: team } = await db.from("merch_teams").select("id").eq("id", teamId).maybeSingle()
      if (!team) return fail(404, "Tim tidak ditemukan")
    }
    const { data, error } = await db.from("merch_sponsor_proposals").insert({
      sponsor_id: sponsorId, team_id: teamId, placement, subsidy_idr: subsidy,
      note: str(input.note, 300), status: "submitted",
    }).select("*").maybeSingle()
    if (error || !data) return fail(500, "Gagal mengirim proposal sponsor")
    await audit(ctx.user.id, "sponsor", "proposal_create", "merch_sponsor_proposals", data.id, { subsidy })
    return json({ ok: true, proposal: data }, 201)
  }
  if (action === "proposal_withdraw") {
    const id = str(input.proposalId, 40)
    if (!isUuid(id)) return fail(400, "Proposal tidak valid")
    const { data: prop } = await db.from("merch_sponsor_proposals").select("*").eq("id", id).eq("sponsor_id", sponsorId).maybeSingle()
    if (!prop) return fail(404, "Proposal tidak ditemukan")
    if (prop.status !== "submitted") return fail(409, "Proposal sudah diputuskan")
    const { error } = await db.from("merch_sponsor_proposals").update({ status: "rejected", note: str(input.note, 300) || "Ditarik sponsor", reviewed_at: new Date().toISOString() }).eq("id", id)
    if (error) return fail(500, "Gagal menarik proposal")
    return json({ ok: true })
  }
  return fail(400, "Aksi sponsor tidak dikenal")
}

// ===========================================================================
// Official store management + directory
// ===========================================================================
export async function handleStore(req: Request) {
  const ctx = await sessionContext().catch(() => null)
  const db = createAdminClient()
  if (req.method === "GET") {
    const slug = new URL(req.url).searchParams.get("slug")
    if (slug) {
      if (!/^[a-z0-9-]{3,48}$/.test(slug)) return fail(400, "Slug toko tidak valid")
      const { data: store } = await db.from("merch_stores").select("id,slug,name,description,moderation,published,owner_id,team_id,margin_pct,created_at")
        .eq("slug", slug).maybeSingle()
      if (!store || !store.published || store.moderation !== "approved") return fail(404, "Toko tidak ditemukan")
      const { data: productRows } = await db.from("merch_store_products")
        .select("id,store_id,design_id,price_idr,base_cost_idr,stock,preorder,active,moderation").eq("store_id", store.id).eq("active", true).eq("moderation", "approved").order("created_at")
      const designIds = [...new Set((productRows || []).map((p: any) => p.design_id))]
      const { data: designs } = designIds.length
        ? await db.from("merch_designs").select("id,name,product,template,colors,font,collar,sleeve,art,revision").in("id", designIds)
        : { data: [] as any[] }
      const dmap = new Map(((designs || []) as any[]).map(d => [d.id, d]))
      return json({
        ok: true, store: { id: store.id, slug: store.slug, name: store.name, description: store.description },
        products: (productRows || []).map((p: any) => {
          const d: any = dmap.get(p.design_id) || {}
          return { ...p, design_name: d.name || "Desain", product: d.product || "", template: d.template ?? 0, colors: d.colors || null, font: d.font ?? 0, collar: d.collar || "Bulat", sleeve: d.sleeve || "Pendek", art: d.art || null }
        }),
      })
    }
    const { data: stores } = await db.from("merch_stores").select("*")
      .eq("published", true).eq("moderation", "approved").order("created_at", { ascending: false }).limit(60)
    const ids = (stores || []).map((s: any) => s.id)
    const { data: products } = ids.length
      ? await db.from("merch_store_products").select("id,store_id,design_id,price_idr,base_cost_idr,stock,preorder,active,moderation").in("store_id", ids).eq("active", true).eq("moderation", "approved")
      : { data: [] as any[] }
    let mine: any = { stores: [], products: [] }
    if (ctx) {
      const { data: own } = await db.from("merch_stores").select("*").eq("owner_id", ctx.user.id).order("created_at", { ascending: false })
      const ownIds = (own || []).map((s: any) => s.id)
      const { data: ownProducts } = ownIds.length
        ? await db.from("merch_store_products").select("*").in("store_id", ownIds).order("created_at", { ascending: false })
        : { data: [] as any[] }
      const { data: designs } = await db.from("merch_designs").select("id,name,product,template,revision,status").eq("owner_id", ctx.user.id).order("updated_at", { ascending: false }).limit(100)
      mine = { stores: own || [], products: ownProducts || [], designs: designs || [] }
    }
    return json({ ok: true, stores: stores || [], products: products || [], mine })
  }
  if (req.method !== "POST") return fail(405, "Metode tidak diizinkan")
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  if (!(await allowRate(`store:${ctx.user.id}`, 60, 300))) return fail(429, "Terlalu banyak aksi toko")
  const parsed = await getJson(req)
  if (!parsed.ok) return parsed.response
  const input = parsed.input
  const action = str(input.action, 40)
  const now = new Date().toISOString()

  if (action === "store_create") {
    const slug = str(input.slug, 48).toLowerCase()
    if (!/^[a-z0-9-]{3,48}$/.test(slug)) return fail(400, "Slug toko 3-48 huruf kecil/angka/tanda hubung")
    const name = str(input.name, 80)
    if (name.length < 2) return fail(400, "Nama toko minimal 2 huruf")
    const { data: team } = input.teamId && isUuid(input.teamId)
      ? await db.from("merch_teams").select("id,owner_id").eq("id", input.teamId).maybeSingle()
      : { data: null as any }
    if (input.teamId && (!team || team.owner_id !== ctx.user.id)) return fail(403, "Tim bukan milik akun ini")
    const { data, error } = await db.from("merch_stores").insert({
      owner_id: ctx.user.id, team_id: team?.id || null, slug, name, description: str(input.description, 400),
      margin_pct: Math.max(0, Math.min(100, Number(input.margin_pct ?? 20) || 20)),
      moderation: "pending", published: false,
    }).select("*").maybeSingle()
    if (error || !data) return fail(/duplicate|unique/i.test(error?.message || "") ? 409 : 500, /duplicate|unique/i.test(error?.message || "") ? "Slug toko sudah dipakai" : "Gagal membuat toko")
    await grantRole(ctx.user.id, "store_owner", null, null)
    await audit(ctx.user.id, "store_owner", "store_create", "merch_stores", data.id, { slug })
    return json({ ok: true, store: data }, 201)
  }
  const storeId = str(input.storeId, 40)
  if (!isUuid(storeId)) return fail(400, "Toko tidak valid")
  const { data: store } = await db.from("merch_stores").select("*").eq("id", storeId).maybeSingle()
  if (!store || store.owner_id !== ctx.user.id) return fail(404, "Toko tidak ditemukan")

  if (action === "store_update") {
    const patch: Record<string, unknown> = { updated_at: now }
    if (input.name !== undefined) { const v = str(input.name, 80); if (v.length < 2) return fail(400, "Nama toko tidak valid"); patch.name = v }
    if (input.description !== undefined) patch.description = str(input.description, 400)
    if (input.margin_pct !== undefined) { const m = Number(input.margin_pct); if (!Number.isFinite(m) || m < 0 || m > 100) return fail(400, "Margin 0-100%"); patch.margin_pct = m }
    const { error } = await db.from("merch_stores").update(patch).eq("id", storeId)
    if (error) return fail(500, "Gagal memperbarui toko")
    return json({ ok: true })
  }
  if (action === "store_submit") {
    if (store.moderation === "approved" && store.published) return fail(409, "Toko sudah tayang")
    const { data: products } = await db.from("merch_store_products").select("id").eq("store_id", storeId).eq("active", true).limit(1)
    if (!products?.length) return fail(409, "Tambahkan produk sebelum mengajukan moderasi")
    const { error } = await db.from("merch_stores").update({ moderation: "pending", published: false, updated_at: now }).eq("id", storeId)
    if (error) return fail(500, "Gagal mengajukan toko")
    await audit(ctx.user.id, "store_owner", "store_submit", "merch_stores", storeId)
    return json({ ok: true, moderation: "pending" })
  }
  if (action === "store_publish") {
    if (store.moderation !== "approved") return fail(409, "Toko belum lolos moderasi admin")
    const published = input.published !== false
    const { error } = await db.from("merch_stores").update({ published, updated_at: now }).eq("id", storeId)
    if (error) return fail(500, "Gagal mengubah publikasi")
    await audit(ctx.user.id, "store_owner", published ? "store_publish" : "store_unpublish", "merch_stores", storeId)
    return json({ ok: true, published })
  }
  if (action === "product_create") {
    const designId = str(input.designId, 40)
    if (!isUuid(designId)) return fail(400, "Desain tidak valid")
    const { data: design } = await db.from("merch_designs").select("*").eq("id", designId).maybeSingle()
    if (!design || design.owner_id !== ctx.user.id) return fail(403, "Desain bukan milik akun ini")
    if (store.team_id && design.base_design_id) {
      // derived variants allowed; basic ownership already verified
    }
    const baseCost = money(input.base_cost_idr)
    const price = money(input.price_idr)
    if (!(baseCost > 0 && baseCost <= 100000000)) return fail(400, "Biaya dasar tidak valid")
    if (!(price >= baseCost && price <= 200000000)) return fail(400, "Harga toko harus >= biaya dasar")
    const stock = Number(input.stock ?? 0)
    if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) return fail(400, "Stok tidak valid")
    const { data, error } = await db.from("merch_store_products").insert({
      store_id: storeId, design_id: designId, base_cost_idr: baseCost, price_idr: price,
      stock, preorder: input.preorder !== false, active: true, moderation: "pending",
    }).select("*").maybeSingle()
    if (error || !data) return fail(/duplicate|unique/i.test(error?.message || "") ? 409 : 500, /duplicate|unique/i.test(error?.message || "") ? "Desain sudah ada di toko" : "Gagal menambah produk toko")
    await audit(ctx.user.id, "store_owner", "product_create", "merch_store_products", data.id, { design_id: designId })
    return json({ ok: true, product: data }, 201)
  }
  if (action === "product_update") {
    const id = str(input.storeProductId, 40)
    if (!isUuid(id)) return fail(400, "Produk tidak valid")
    const { data: sp } = await db.from("merch_store_products").select("*").eq("id", id).eq("store_id", storeId).maybeSingle()
    if (!sp) return fail(404, "Produk toko tidak ditemukan")
    const patch: Record<string, unknown> = { moderation: "pending" }
    if (input.price_idr !== undefined) {
      const price = money(input.price_idr)
      if (!(price >= Number(sp.base_cost_idr) && price <= 200000000)) return fail(400, "Harga tidak valid")
      patch.price_idr = price
    }
    if (input.stock !== undefined) {
      const stock = Number(input.stock)
      if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) return fail(400, "Stok tidak valid")
      patch.stock = stock
    }
    if (input.preorder !== undefined) patch.preorder = input.preorder === true
    if (input.active !== undefined) patch.active = input.active === true
    const { error } = await db.from("merch_store_products").update(patch).eq("id", id)
    if (error) return fail(500, "Gagal memperbarui produk")
    return json({ ok: true })
  }
  return fail(400, "Aksi toko tidak dikenal")
}

// ===========================================================================
// Account dashboard ("/merch/my")
// ===========================================================================
export async function handleMy(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const uid = ctx.user.id
  const [{ data: designs }, { data: teams }, { data: orders }, { data: assets }, { data: stores }, { data: licenses }] = await Promise.all([
    db.from("merch_designs").select("id,name,product,template,revision,status,updated_at,logo_asset_id,colors,font,collar,sleeve,name_text,number_text,position,art").eq("owner_id", uid).order("updated_at", { ascending: false }).limit(60),
    db.from("merch_teams").select("id,name,product,target_qty,locked,payer_mode,approved_at,created_at,invite_token_hash,token_expires_at,token_revoked_at").eq("owner_id", uid).order("created_at", { ascending: false }).limit(40),
    db.from("merch_orders").select("id,kind,state,total_idr,sponsor_idr,refunded_idr,invoice,created_at,paid_at,design_id,team_id").eq("buyer_id", uid).order("created_at", { ascending: false }).limit(60),
    db.from("merch_assets").select("id,kind,filename,mime,byte_size,width,height,metrics,created_at").eq("owner_id", uid).order("created_at", { ascending: false }).limit(60),
    db.from("merch_stores").select("id,slug,name,moderation,published").eq("owner_id", uid).limit(30),
    db.from("merch_design_licenses").select("*").eq("creator_id", uid).limit(50),
  ])
  const teamIds = (teams || []).map((t: any) => t.id)
  const { data: members } = teamIds.length
    ? await db.from("merch_team_members").select("team_id,user_id,display_name,number,size,qty").in("team_id", teamIds)
    : { data: [] as any[] }
  const { data: sponsor } = await db.from("merch_sponsors").select("*").eq("owner_id", uid).maybeSingle()
  return json({
    ok: true, user: { id: uid, email: ctx.user.email, name: ctx.user.user_metadata?.full_name || ctx.user.user_metadata?.name || "" },
    roles: ctx.grants, isAdmin: ctx.isAdmin, isAuditor: ctx.isAuditor,
    designs: designs || [],
    teams: (teams || []).map((t: any) => ({
      ...t, invite_token_hash: undefined, has_active_invite: !!t.invite_token_hash && !t.token_revoked_at && !!t.token_expires_at && new Date(t.token_expires_at).getTime() > Date.now(),
      member_count: (members || []).filter((m: any) => m.team_id === t.id).length,
      total_qty: (members || []).filter((m: any) => m.team_id === t.id).reduce((s: number, m: any) => s + Number(m.qty), 0),
    })),
    orders: orders || [], assets: assets || [], stores: stores || [], licenses: licenses || [], sponsor: sponsor || null,
  })
}

/** Harga mitra yang setelah markup melewati daftar harga Stadione: peringatan untuk admin. */
async function priceWarnings() {
  const db = createAdminClient()
  const { data } = await db.from("merch_partner_prices").select("service_id,item,package,price_idr,merch_vendor_services(vendor_id)")
  const { markup_pct } = await loadSettings()
  const table = await loadPriceTable()
  const out: any[] = []
  for (const r of (data || []) as any[]) {
    const list = table[`base.${r.item}.${r.package}`]
    const sell = sellFromPartner(Number(r.price_idr), markup_pct)
    if (list && sell > list) out.push({ vendor_id: r.merch_vendor_services?.vendor_id, service_id: r.service_id, item: r.item, package: r.package, partner_idr: r.price_idr, sell_idr: sell, list_idr: list, max_partner_idr: maxPartnerForList(list, markup_pct) })
  }
  return out
}

/** Mitra melihat harga jual dan bagiannya sendiri; bagian Stadione dan angka markup tidak ikut. */
function stripPartnerPricing(o: any) {
  const pricing = o?.snapshot?.design?.pricing
  if (!pricing) return o
  const { platform_idr: _p, markup_pct: _m, price_source: _s, ...rest } = pricing
  return { ...o, snapshot: { ...o.snapshot, design: { ...o.snapshot.design, pricing: rest } } }
}
