import { rankOptions, recommendReason } from "./ranking"
import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  MAX_TEAM_QTY, MAX_MEMBER_QTY, RFQ_THRESHOLD_QTY, SIZES, ZONES,
  isHex, supportsNameNumber,
} from "./catalog"
import { sha256Hex, stableStringify, isUuid } from "./http"
import { artAssetIds, type ArtSpec } from "./art/spec"
import { ART_ORDERS_CLOSED, artOrderBlocked } from "./art-orders"
import { validateOrderRoster, type OrderRosterRow } from "./order-roster"
import { parseDestination } from "./shipping-zone"
import { STANDARD_DAYS, canNegotiate, qtyError, readyOn, rushAllowed, rushFee } from "./partner-rules"
import { loadHolidays, loadSettings } from "./calendar"
import { priceOrder, sellFromPartner, type PriceLine } from "./price-list"
import { loadPriceTable } from "./price-table"

export interface DesignRow {
  id: string; owner_id: string; name: string; product: string; template: number; colors: string[]
  logo_asset_id: string | null; font: number; collar: string; sleeve: string
  name_text: string; number_text: string; position: number; revision: number; status: string
  art?: ArtSpec | null
}
export interface RosterRow {
  id?: string; display_name: string; number: string | null; size: string; qty: number
  user_id?: string | null
}

export function validateDesignFields(input: Record<string, unknown>) {
  const product = String(input.product ?? "")
  const template = Number(input.template)
  const colors = input.colors
  const font = Number(input.font ?? 0)
  const collar = String(input.collar ?? "Bulat")
  const sleeve = String(input.sleeve ?? "Pendek")
  const name = String(input.name ?? "").trim().toUpperCase()
  const number = String(input.number ?? "").trim()
  const position = Number(input.position ?? 0)
  const errors: string[] = []
  if (!product || product.length > 30) errors.push("Produk tidak valid")
  if (!Number.isInteger(template) || template < 0 || template > 29) errors.push("Motif di luar katalog")
  if (!Array.isArray(colors) || colors.length !== 3 || !colors.every(isHex)) errors.push("Palet warna tidak valid")
  if (!Number.isInteger(font) || font < 0 || font > 3) errors.push("Font tidak valid")
  if (!["Bulat", "V", "Polo"].includes(collar)) errors.push("Model kerah tidak valid")
  if (!["Pendek", "Panjang", "Singlet"].includes(sleeve)) errors.push("Lengan tidak valid")
  if (name.length > 16 || (name && !/^[A-Z0-9 .'-]+$/.test(name))) errors.push("Nama 1-16 huruf")
  if (number && !/^[0-9]{1,3}$/.test(number)) errors.push("Nomor 1-3 angka")
  if (!Number.isInteger(position) || position < 0 || position > 2) errors.push("Posisi logo tidak valid")
  return {
    errors,
    value: {
      product, template, colors: Array.isArray(colors) ? (colors as string[]).map(c => c.toLowerCase()) : [],
      font, collar, sleeve,
      name: supportsNameNumber(product) ? name : "",
      number: supportsNameNumber(product) ? number : "",
      position,
    },
  }
}

export function tierUnitIdr(baseUnit: number, tiers: unknown, qty: number): number {
  let unit = baseUnit
  if (Array.isArray(tiers)) {
    for (const t of tiers) {
      if (!t || typeof t !== "object") continue
      const min = Number((t as any).min_qty)
      const price = Number((t as any).unit_idr)
      if (Number.isInteger(min) && min >= 1 && Number.isInteger(price) && price > 0 && qty >= min) {
        unit = Math.min(unit, price)
      }
    }
  }
  return unit
}

export interface MatchedVendor {
  vendor_id: string; vendor_name: string; city: string; rating: number; qc_pass_rate: number; lead_days: number
  service_id: string; slot_id: string; sku: string; unit_idr: number; qty: number; moq: number; remaining: number
  compat_score: number; shipping_idr: number; total_idr: number; etc_min_days: number; etc_max_days: number
  carrier: string; score: number; unavailable_reason?: string
  /** Mitra teratas yang tersedia; pembeli boleh memilih mitra lain di bawahnya. */
  recommended: boolean; recommend_reason?: string
  standard_days: number
  /** Paling cepat berapa hari bila pembeli minta kilat; null bila mitra tidak melayani kilat. */
  rush_min_days: number | null
  /** Perkiraan tanggal siap bila mitra menerima sekarang (YYYY-MM-DD). Tanggal pasti muncul setelah mitra menerima. */
  ready_estimate: string
  /** Perkiraan siap bila pembeli memilih kilat paling cepat; null bila tidak ada kilat. */
  rush_estimate: string | null
  /** Hanya bila pembeli mengisi tanggal main: apakah tiba sebelum tanggal itu (standar, atau dengan kilat). */
  meets_date: boolean | null
  meets_date_with_rush: boolean | null
  negotiable: boolean
}
export interface MatchInput { product: string; qty: number; zone: string; neededBy?: string | null; item?: string; pkg?: string }

/** Smart Match: verified vendors with capacity, landed cost (incl. shipping), lead time and measured quality. */
export async function smartMatch(input: MatchInput) {
  const db = createAdminClient()
  const qty = Math.max(1, Math.floor(Number(input.qty) || 1))
  const zone = (ZONES as readonly string[]).includes(input.zone) ? input.zone : "DIY"
  const { data: services } = await db.from("merch_vendor_services").select("*")
    .eq("category", input.product).eq("active", true)
  const list = (services || []) as any[]
  const { data: rates } = await db.from("merch_shipping_rates").select("*")
    .eq("zone", zone).eq("active", true).order("base_idr", { ascending: true })
  const rate = (rates || [])[0] as any
  const shipping = rate ? Number(rate.base_idr) + Number(rate.per_unit_idr) * qty : 0
  if (!list.length) return { options: [] as MatchedVendor[], shipping: rate || null, rfq: qty >= RFQ_THRESHOLD_QTY }
  const vendorIds = [...new Set(list.map(s => s.vendor_id))]
  const { data: vendors } = await db.from("merch_vendors").select("*").in("id", vendorIds)
  const vmap = new Map(((vendors || []) as any[]).map(v => [v.id, v]))
  const { data: slots } = await db.from("merch_slots").select("*").in("vendor_id", vendorIds).eq("active", true)
  const now = Date.now()
  const holidays = await loadHolidays()
  const needed = /^\d{4}-\d{2}-\d{2}$/.test(String(input.neededBy || "")) ? String(input.neededBy) : null
  const options: MatchedVendor[] = []
  // Harga resmi Stadione sama untuk semua mitra; bila paket dipilih, daftar mitra memakainya.
  const pu = input.pkg ? priceOrder({ item: input.item || "atasan", pkg: input.pkg, qty: Math.max(qty, 5), sizes: [] }, await loadPriceTable()) : null
  const platformUnit = pu && !pu.error ? pu.unit_idr : null
  const markup = (await loadSettings()).markup_pct
  const ppMap = new Map<string, number>()
  if (input.pkg) {
    const { data: pps } = await db.from("merch_partner_prices").select("service_id,price_idr").in("service_id", list.map(x => x.id)).eq("item", input.item || "atasan").eq("package", input.pkg)
    for (const r of (pps || []) as any[]) ppMap.set(r.service_id, Number(r.price_idr))
  }
  for (const s of list) {
    const v = vmap.get(s.vendor_id)
    const unit = ppMap.has(s.id) ? sellFromPartner(ppMap.get(s.id) as number, markup) : platformUnit ?? tierUnitIdr(Number(s.unit_idr), s.tiers, qty)
    const vSlots = ((slots || []) as any[]).filter(sl => sl.vendor_id === s.vendor_id && sl.sku === s.sku)
      .sort((a, b) => b.remaining - a.remaining)
    const slot = vSlots.find(sl => new Date(sl.valid_until).getTime() > now && sl.remaining >= qty && qty >= sl.moq)
    let reason: string | undefined
    if (!v) reason = "Data vendor tidak ditemukan"
    else if (v.status !== "verified") reason = "Vendor belum terverifikasi"
    else if (qtyError(qty)) reason = qtyError(qty) as string
    else if (qty < Number(s.moq)) reason = `Minimal pesanan di mitra ini ${s.moq} pcs`
    else if (!slot) reason = "Kapasitas atau nomor slot belum tersedia"
    else if (!rate) reason = "Tarif ongkir zona belum tersedia"
    const compat = [v?.status === "verified" ? 1 : 0, slot ? 1 : 0, rate ? 1 : 0].reduce((a, b) => a + b, 0)
    const total = unit * qty + shipping
    const rating = Number(v?.rating || 0), qc = Number(v?.qc_pass_rate || 0)
    const score = reason ? -1 : (rating / 5) * 25 + (qc / 100) * 20 +
      Math.max(0, 25 - Number(s.lead_days || 30) / 2) + (compat / 3) * 15
    options.push({
      vendor_id: s.vendor_id, vendor_name: v?.name || "Vendor", city: v?.city || "", rating, qc_pass_rate: qc,
      lead_days: Number(s.lead_days), service_id: s.id, slot_id: slot?.id || "", sku: s.sku, unit_idr: unit,
      qty, moq: Number(s.moq), remaining: slot?.remaining ?? 0, compat_score: compat,
      shipping_idr: shipping, total_idr: total,
      etc_min_days: (Number(rate?.etd_min_days) || 0) + Number(s.lead_days),
      etc_max_days: (Number(rate?.etd_max_days) || 0) + Number(s.lead_days),
      carrier: rate ? `${rate.carrier} ${rate.service}` : "", score: Math.round(score * 10) / 10,
      unavailable_reason: reason, recommended: false, recommend_reason: "",
      standard_days: Number(v?.standard_days) || STANDARD_DAYS,
      rush_min_days: v?.rush_min_days == null ? null : Number(v.rush_min_days),
      ready_estimate: readyOn(new Date(), Number(v?.standard_days) || STANDARD_DAYS, holidays),
      rush_estimate: v?.rush_min_days == null ? null : readyOn(new Date(), Number(v.rush_min_days), holidays),
      meets_date: null, meets_date_with_rush: null,
      negotiable: canNegotiate(qty) && !reason,
    })
    if (needed) {
      // Tiba sebelum tanggal main = tanggal siap ditambah waktu kirim terlama.
      const o = options[options.length - 1]
      const etdMax = Number(rate?.etd_max_days) || 0
      const arrive = (d: string) => new Date(new Date(d + "T00:00:00Z").getTime() + etdMax * 86_400_000).toISOString().slice(0, 10)
      o.meets_date = arrive(o.ready_estimate) <= needed
      o.meets_date_with_rush = o.rush_estimate ? arrive(o.rush_estimate) <= needed : false
    }
  }
  rankOptions(options)
  // Mitra yang tidak sanggup sebelum tanggal main tidak direkomendasikan (tetap terlihat, dengan keterangan).
  const top = options.find(o => !o.unavailable_reason && (o.meets_date !== false))
  if (top) { top.recommended = true; top.recommend_reason = recommendReason(top, options) }
  return { options, shipping: rate || null, rfq: qty >= RFQ_THRESHOLD_QTY }
}

export interface QuotePart {
  part_key: string; payer_label: string; amount_idr: number; payer_user_id?: string | null
}
export interface QuoteSuccess { ok: true; quote: any; approval_hash?: string }
export interface QuoteError { ok: false; status: number; error: string; details?: unknown; approval_hash?: string }

function splitTeamParts(team: any, members: RosterRow[], total: number, sponsor: number, sponsorPayerId: string | null): QuotePart[] {
  const buyerTotal = total - sponsor
  const sponsorPart: QuotePart[] = sponsor > 0
    ? [{ part_key: "sponsor", payer_label: "Sponsor", amount_idr: sponsor, payer_user_id: sponsorPayerId }] : []
  if (team.payer_mode === "Sponsor") {
    if (sponsor <= 0) throw new Error("Subsidi sponsor belum disetujui")
    return [...sponsorPart, ...(buyerTotal > 0
      ? [{ part_key: "ketua", payer_label: "Ketua tim (sisa)", amount_idr: buyerTotal }] : [])]
  }
  if (team.payer_mode === "Ketua") {
    return [...sponsorPart, { part_key: "ketua", payer_label: "Ketua tim", amount_idr: buyerTotal }]
  }
  // Anggota: every member is billed their own proportional share. Never charge the whole team to one member.
  const sumQty = members.reduce((s, m) => s + m.qty, 0) || 1
  const parts: QuotePart[] = [...sponsorPart]
  let allocated = 0
  members.forEach((m, i) => {
    const amount = i === members.length - 1
      ? buyerTotal - allocated
      : Math.round((buyerTotal * m.qty) / sumQty)
    allocated += amount
    if (amount > 0) {
      parts.push({
        part_key: `anggota:${m.id || i}`, payer_label: `${m.display_name} #${m.number || "-"}`,
        amount_idr: amount, payer_user_id: m.user_id || null,
      })
    }
  })
  return parts.filter(p => p.amount_idr > 0)
}

/**
 * Server-authoritative quote builder. Prices come from vendor services, shipping
 * from the rate table, sponsor subsidy from approved proposals and team shares
 * from the locked roster. Client-sent prices are never trusted.
 * With `internalProbe`, returns the approval hash without persist and without requiring a prior approval.
 */
export async function buildQuote(
  userId: string,
  input: Record<string, unknown>,
  opts: { internalProbe?: boolean } = {},
): Promise<QuoteSuccess | QuoteError> {
  const db = createAdminClient()
  const kind = String(input.kind || "single")
  if (!["single", "team", "store"].includes(kind)) return { ok: false, status: 400, error: "Jenis pesanan tidak dikenal" }

  let design: DesignRow | null = null
  let team: any = null
  let store: any = null
  let storeProduct: any = null
  let members: RosterRow[] = []
  let inputQty = Number(input.qty)
  if (!Number.isInteger(inputQty) || inputQty < 1 || inputQty > MAX_TEAM_QTY) {
    return { ok: false, status: 400, error: "Jumlah pesanan 1-10000 pcs" }
  }
  const isFollowup = input.followupOf != null && input.followupOf !== ""
  const followupQty = inputQty
  if (isFollowup) {
    if (!isUuid(input.followupOf)) return { ok: false, status: 400, error: "Pesanan awal tidak valid" }
    if (inputQty > 4) return { ok: false, status: 422, error: "Pesanan susulan 1 sampai 4 jersey. Mulai 5 jersey, pesan seperti biasa." }
  } else if (kind !== "store") {
    const minErr = qtyError(inputQty)
    if (minErr) return { ok: false, status: 422, error: minErr }
  }
  const neededBy = /^\d{4}-\d{2}-\d{2}$/.test(String(input.neededBy || "")) ? String(input.neededBy) : null
  let followupSurchargePct = 0
  let inheritedPrice: any = null
  let followupSlot: string | null = null
  if (isFollowup) {
    const { data: base } = await db.from("merch_orders").select("id,buyer_id,state,kind,refunded_idr,snapshot").eq("id", input.followupOf).eq("buyer_id", userId).maybeSingle()
    if (!base || base.state !== "paid" || Number(base.refunded_idr) > 0) return { ok: false, status: 409, error: "Pesanan susulan hanya untuk pesanan yang sudah dibayar" }
    if (base.kind !== "single") return { ok: false, status: 409, error: "Susulan untuk pesanan tim lewat CS dulu ya" }
    const { data: bf } = await db.from("merch_fulfillments").select("decision,decided_at,production_state,cancelled_at").eq("order_id", base.id).maybeSingle()
    if (!bf || bf.decision !== "accepted" || bf.cancelled_at || bf.production_state === "delivered") {
      return { ok: false, status: 409, error: "Pesanan susulan bisa dibuat setelah mitra menerima pesanan awal dan sebelum barang diterima" }
    }
    const { data: hold } = await db.from("merch_holds").select("slot_id").eq("order_id", base.id).maybeSingle()
    if (!hold) return { ok: false, status: 409, error: "Mitra pesanan awal tidak ditemukan" }
    followupSlot = hold.slot_id
    inheritedPrice = (base as any).snapshot?.design?.price || null
    const rules = await loadSettings()
    const freeUntil = new Date(bf.decided_at).getTime() + rules.followup_free_days * 86_400_000
    followupSurchargePct = Date.now() <= freeUntil ? 0 : rules.followup_surcharge_pct
    input = { ...input, reorderOf: input.followupOf, rushDays: undefined, negotiationId: undefined }
  }

  // Reorder: derive inputs from an owned previous order snapshot (fresh server pricing).
  if (input.reorderOf) {
    if (!isUuid(input.reorderOf)) return { ok: false, status: 400, error: "Pesanan tidak valid" }
    const { data: old } = await db.from("merch_orders").select("*").eq("id", input.reorderOf).eq("buyer_id", userId).maybeSingle()
    if (!old) return { ok: false, status: 404, error: "Pesanan tidak ditemukan" }
    const oldSpec = old.snapshot?.design || {}
    if (!inheritedPrice) inheritedPrice = old.snapshot?.design?.price || null
    if (artOrderBlocked(oldSpec)) return { ok: false, status: 409, error: ART_ORDERS_CLOSED }
    input = {
      ...input,
      kind: old.kind || "single",
      qty: old.snapshot?.qty || oldSpec.qty,
      designId: old.design_id || undefined, teamId: old.team_id || undefined,
      size: old.snapshot?.size || oldSpec.size,
      zone: old.snapshot?.shipping?.zone || oldSpec.shipping?.zone || "DIY",
      design: oldSpec,
      // Pesan ulang membawa rincian ukuran dan tujuan yang sama, dengan harga baru dari server.
      ...((old.kind || "single") !== "team" && Array.isArray(oldSpec.roster) && oldSpec.roster.length && !input.roster
        ? { roster: oldSpec.roster } : {}),
      ...(oldSpec.shipping?.destination && !input.destination
        ? { destination: { province: oldSpec.shipping.destination.province_code, city: oldSpec.shipping.destination.city } } : {}),
      storeSlug: oldSpec.store_slug || undefined,
      storeProductId: oldSpec.store_product_id || undefined,
    }
    inputQty = Number(input.qty)
    if (isFollowup) { input = { ...input, qty: followupQty, slotId: followupSlot }; inputQty = followupQty }
  }

  let product = String(input.product ?? "")
  let spec: Record<string, unknown> = {}

  if (kind === "store") {
    const slug = String(input.storeSlug || "")
    if (!/^[a-z0-9-]{3,48}$/.test(slug)) return { ok: false, status: 400, error: "Toko tidak valid" }
    const { data: st } = await db.from("merch_stores").select("*").eq("slug", slug).maybeSingle()
    if (!st || !st.published || st.moderation !== "approved") {
      return { ok: false, status: 404, error: "Toko belum tayang atau belum lolos moderasi" }
    }
    store = st
    if (!isUuid(input.storeProductId)) return { ok: false, status: 400, error: "Pilih produk toko" }
    const { data: sp } = await db.from("merch_store_products").select("*")
      .eq("id", input.storeProductId).eq("store_id", st.id).maybeSingle()
    if (!sp || !sp.active || sp.moderation !== "approved") return { ok: false, status: 404, error: "Produk toko tidak tersedia" }
    storeProduct = sp
    if (!sp.preorder && sp.stock < inputQty) return { ok: false, status: 409, error: `Stok tersisa ${sp.stock}` }
    const { data: d } = await db.from("merch_designs").select("*").eq("id", sp.design_id).maybeSingle()
    if (!d) return { ok: false, status: 409, error: "Desain toko hilang" }
    design = d as DesignRow
    product = design.product
  } else if (kind === "team") {
    if (!isUuid(input.teamId)) return { ok: false, status: 400, error: "Tim tidak valid" }
    const { data: t } = await db.from("merch_teams").select("*").eq("id", input.teamId).maybeSingle()
    if (!t) return { ok: false, status: 404, error: "Tim tidak ditemukan" }
    if (t.owner_id !== userId) return { ok: false, status: 403, error: "Hanya ketua tim yang dapat membuat pesanan" }
    if (!t.locked) return { ok: false, status: 409, error: "Kunci daftar tim terlebih dahulu" }
    team = t
    const { data: mem } = await db.from("merch_team_members").select("*")
      .eq("team_id", t.id).order("joined_at")
    members = (mem || []) as RosterRow[]
    if (!members.length) return { ok: false, status: 409, error: "Tim belum punya anggota" }
    const sum = members.reduce((s, m) => s + m.qty, 0)
    if (inputQty !== sum) {
      return { ok: false, status: 409, error: `Jumlah tidak cocok dengan rekap tim (${sum} pcs)`, details: { expectedQty: sum } }
    }
    if (t.design_id) {
      const { data: d } = await db.from("merch_designs").select("*").eq("id", t.design_id).maybeSingle()
      if (!d) return { ok: false, status: 409, error: "Desain tim hilang" }
      design = d as DesignRow
    }
    product = t.product
  } else if (isUuid(input.designId)) {
    const { data: d } = await db.from("merch_designs").select("*").eq("id", input.designId).maybeSingle()
    if (!d) return { ok: false, status: 404, error: "Desain tidak ditemukan" }
    if (d.owner_id !== userId) return { ok: false, status: 403, error: "Desain milik akun lain" }
    design = d as DesignRow
    product = design.product
  } else if (!input.reorderOf) {
    const v = validateDesignFields({ ...input, size: input.size })
    if (v.errors.length) return { ok: false, status: 400, error: v.errors[0], details: v.errors }
  }

  if (design) {
    if (kind !== "store" && design.owner_id !== userId) return { ok: false, status: 403, error: "Desain milik akun lain" }
    if (design.status === "archived") return { ok: false, status: 409, error: "Desain diarsipkan" }
    if (artOrderBlocked(design)) return { ok: false, status: 409, error: ART_ORDERS_CLOSED }
    product = design.product
  } else if (kind === "single") {
    const rawDesign = (input.reorderOf ? input.design : input) as Record<string, unknown>
    const v = validateDesignFields({ ...rawDesign, product, template: rawDesign.template, colors: rawDesign.colors, name: rawDesign.name, number: rawDesign.number, position: rawDesign.position, font: rawDesign.font, collar: rawDesign.collar, sleeve: rawDesign.sleeve })
    if (v.errors.length) return { ok: false, status: 400, error: v.errors[0], details: v.errors }
    spec = { ...v.value }
    product = v.value.product
  } else if (kind === "team" && !design) {
    const rawDesign = { product, template: team.template, colors: team.colors, font: team.font, collar: team.collar, sleeve: team.sleeve, name: "", number: "", position: 0 }
    const v = validateDesignFields(rawDesign)
    if (v.errors.length) return { ok: false, status: 409, error: "Desain tim tidak valid" }
    spec = { ...v.value }
  }
  if (!product) return { ok: false, status: 400, error: "Pilih produk terlebih dahulu" }
  let orderRoster: OrderRosterRow[] = []
  if (input.roster != null && kind !== "team") {
    const r = validateOrderRoster(input.roster, inputQty, supportsNameNumber(product))
    if (!r.ok) return { ok: false, status: 400, error: r.error }
    orderRoster = r.rows
  }
  const size = String(orderRoster[0]?.size || input.size || "L")
  if (!(SIZES as readonly string[]).includes(size)) return { ok: false, status: 400, error: "Ukuran tidak dikenal" }

  const designSpec: Record<string, unknown> = design
    ? {
        design_id: design.id, revision: design.revision, design_checksum: "",
        product: design.product, template: design.template, colors: design.colors, font: design.font,
        collar: design.collar, sleeve: design.sleeve, name: design.name_text, number: design.number_text,
        position: design.position,
        ...(design.art ? { art: design.art } : {}),
      }
    : { design_id: null, revision: 1, design_checksum: "", ...spec }

  if (design) {
    const { data: rev } = await db.from("merch_design_revisions").select("*")
      .eq("design_id", design.id).eq("revision", design.revision).maybeSingle()
    if (!rev) return { ok: false, status: 409, error: "Simpan revisi desain sebelum memesan" }
    if (input.designRevision != null && Number(input.designRevision) !== design.revision) {
      return { ok: false, status: 409, error: "Revisi desain berubah. Muat ulang harga." }
    }
    designSpec.design_checksum = rev.checksum
    if (design.logo_asset_id) {
      const { data: asset } = await db.from("merch_assets")
        .select("id,owner_id,mime,byte_size,width,height,checksum,metrics").eq("id", design.logo_asset_id).maybeSingle()
      if (!asset) return { ok: false, status: 403, error: "Aset logo tidak tersedia" }
      if (kind !== "store" && asset.owner_id !== userId) return { ok: false, status: 403, error: "Aset logo bukan milik akun ini" }
      designSpec.logo = {
        asset_id: asset.id, checksum: asset.checksum, mime: asset.mime,
        width: asset.width, height: asset.height,
      }
    } else designSpec.logo = null
    const artIds = design.art ? artAssetIds(design.art) : []
    if (artIds.length) {
      const { data: rows } = await db.from("merch_assets").select("id,owner_id,mime,width,height,checksum").in("id", artIds)
      const found = (rows || []) as any[]
      for (const id of artIds) {
        const a = found.find(r => r.id === id)
        if (!a) return { ok: false, status: 409, error: "Gambar desain tidak tersedia. Unggah ulang di studio." }
        if (a.owner_id !== design.owner_id) return { ok: false, status: 403, error: "Gambar desain bukan milik akun ini" }
      }
      designSpec.art_assets = artIds.map(id => {
        const a = found.find(r => r.id === id)
        return { asset_id: a.id, checksum: a.checksum, mime: a.mime, width: a.width, height: a.height }
      })
    }
  } else designSpec.logo = null

  // Vendor service + slot (capacity) selection
  let service: any = null, slot: any = null
  if (kind === "store") {
    const { data: svcs } = await db.from("merch_vendor_services").select("*").eq("category", product).eq("active", true)
    const { data: sls } = await db.from("merch_slots").select("*").eq("active", true)
    for (const s of ((svcs || []) as any[]).sort((a, b) => a.unit_idr - b.unit_idr)) {
      const sl = ((sls || []) as any[]).find(x =>
        x.service_id === s.id && x.vendor_id === s.vendor_id && x.sku === s.sku &&
        x.remaining >= inputQty && inputQty >= Math.max(x.moq, s.moq) &&
        new Date(x.valid_until).getTime() > Date.now())
      if (sl) { service = s; slot = sl; break }
    }
    if (!service || !slot) return { ok: false, status: 409, error: "Kapasitas produksi toko belum tersedia" }
  } else {
    if (!isUuid(input.slotId)) return { ok: false, status: 409, error: "Pilih vendor yang tersedia" }
    const { data: sl } = await db.from("merch_slots").select("*").eq("id", input.slotId).maybeSingle()
    if (!sl || !sl.active) return { ok: false, status: 409, error: "Slot vendor tidak tersedia" }
    const { data: sv } = await db.from("merch_vendor_services").select("*").eq("id", sl.service_id || "").maybeSingle()
    if (!sv || !sv.active || sv.category !== product) return { ok: false, status: 409, error: "Layanan vendor tidak cocok untuk produk ini" }
    if (sl.vendor_id !== sv.vendor_id || sl.sku !== sv.sku) return { ok: false, status: 409, error: "Slot vendor tidak cocok" }
    if (sl.remaining < inputQty) return { ok: false, status: 409, error: `Kapasitas tersisa ${sl.remaining} pcs` }
    if (!isFollowup && inputQty < Math.max(sl.moq, sv.moq)) return { ok: false, status: 422, error: `Minimal pesanan ${Math.max(sl.moq, sv.moq)} pcs` }
    if (new Date(sl.valid_until).getTime() <= Date.now()) return { ok: false, status: 409, error: "Tarif vendor kedaluwarsa" }
    service = sv; slot = sl
  }
  const { data: vendor } = await db.from("merch_vendors")
    .select("id,name,status,lead_days,rating,qc_pass_rate,standard_days,rush_min_days").eq("id", service.vendor_id).maybeSingle()
  if (!vendor || vendor.status !== "verified") return { ok: false, status: 409, error: "Vendor belum terverifikasi" }

  let unitIdr = kind === "store" ? Number(storeProduct.price_idr) : tierUnitIdr(Number(service.unit_idr), service.tiers, inputQty)
  // Harga resmi Stadione: satu daftar untuk semua mitra, dihitung di server dari produk dan paket bahan.
  let priceLines: PriceLine[] = []
  let addonsIdr = 0
  let priceMeta: Record<string, unknown> | null = null
  let priceArgs: any = null, priceTable: any = null, markupPct = 15
  let priceRes: ReturnType<typeof priceOrder> | null = null
  if (kind !== "store") {
    const item = String(input.item ?? inheritedPrice?.item ?? "atasan")
    const pkg = String(input.package ?? inheritedPrice?.package ?? (kind === "team" ? "standar" : ""))
    const sizes: string[] = kind === "team" ? members.flatMap(m => Array(m.qty).fill(m.size))
      : orderRoster.length ? orderRoster.flatMap(r => Array(r.qty).fill(r.size)) : Array(inputQty).fill(size)
    const extras = Array.isArray(input.extras) ? (input.extras as any[]).slice(0, 8).map(e => ({ type: String(e?.type), spots: Number(e?.spots) })) : (inheritedPrice?.extras || [])
    const rules = await loadSettings()
    markupPct = rules.markup_pct
    const { data: pp } = await db.from("merch_partner_prices").select("price_idr").eq("service_id", service.id).eq("item", item).eq("package", pkg).maybeSingle()
    priceArgs = { item, pkg, qty: inputQty, sizes, sleeve: String(designSpec.sleeve || ""), collar: String(designSpec.collar || ""), extras, followup: isFollowup, partnerUnit: pp ? Number(pp.price_idr) : null, markupPct }
    priceTable = await loadPriceTable()
    const pr = priceOrder(priceArgs, priceTable)
    if (pr.error) return { ok: false, status: 400, error: pr.error }
    unitIdr = pr.unit_idr
    priceLines = pr.lines; addonsIdr = pr.addons_idr; priceRes = pr
    priceMeta = { item, package: pkg, extras, lines: pr.lines, addons_idr: pr.addons_idr, list_unit_idr: pr.unit_idr }
  }
  // Harga hasil nego: hanya bila sudah disepakati mitra, milik pembeli ini, belum kedaluwarsa, dan cocok dengan pesanan.
  let negotiationId: string | null = null
  if (input.negotiationId != null && input.negotiationId !== "") {
    if (kind === "store" || !isUuid(input.negotiationId)) return { ok: false, status: 400, error: "Nego tidak valid" }
    const { data: n } = await db.from("merch_negotiations").select("*").eq("id", input.negotiationId).maybeSingle()
    if (!n || n.buyer_id !== userId || n.status !== "accepted" || !n.locked_until || new Date(n.locked_until).getTime() <= Date.now()) {
      return { ok: false, status: 409, error: "Harga hasil nego sudah tidak berlaku. Ajukan lagi atau pesan dengan harga biasa." }
    }
    if (n.service_id !== service.id || n.slot_id !== slot.id || n.qty !== inputQty || !canNegotiate(inputQty)) {
      return { ok: false, status: 409, error: "Harga hasil nego tidak cocok dengan pesanan ini" }
    }
    if (!Number.isInteger(n.agreed_unit_idr) || n.agreed_unit_idr >= unitIdr) {
      return { ok: false, status: 409, error: "Harga hasil nego tidak valid" }
    }
    unitIdr = n.agreed_unit_idr
    negotiationId = n.id
    if (priceArgs) priceRes = priceOrder({ ...priceArgs, agreedSellUnit: unitIdr }, priceTable)
  }
  const subtotalIdr = unitIdr * inputQty
  const discountIdr = 0
  // Susulan lewat batas hari: tambahan biaya (persen dari pengaturan admin), seluruhnya untuk mitra.
  const followupPartIdr = followupSurchargePct > 0 ? Math.round((subtotalIdr * followupSurchargePct) / 100) : 0
  const surchargeIdr = (followupSurchargePct > 0 ? Math.round((subtotalIdr * followupSurchargePct) / 100) : 0) + addonsIdr
  // Kilat: 25% dari nilai pesanan, tidak ikut dinego. Hanya bila mitra melayani dan hari yang diminta masuk akal.
  let rushIdr = 0
  let promisedDays = Number(vendor.standard_days) || STANDARD_DAYS
  if (input.rushDays != null && input.rushDays !== "") {
    const rd = Number(input.rushDays)
    if (kind === "store") return { ok: false, status: 400, error: "Produk toko tidak bisa kilat" }
    if (!rushAllowed(rd, vendor.rush_min_days, Number(vendor.standard_days) || STANDARD_DAYS)) {
      return { ok: false, status: 409, error: "Mitra ini belum bisa mengerjakan secepat itu. Pilih jadwal standar atau mitra lain." }
    }
    rushIdr = rushFee(subtotalIdr - discountIdr + addonsIdr).total
    promisedDays = rd
  }

  // Shipping
  let destination: { province_code: string; province: string; city: string } | null = null
  let zone = String(input.zone || "")
  if (input.destination != null) {
    const d = parseDestination(input.destination)
    if (!d.ok) return { ok: false, status: 400, error: d.error }
    zone = d.zone
    destination = d.destination
  }
  // Ambil sendiri di tempat mitra: tanpa ongkir. Ongkir selalu di luar harga pesanan dan tidak kena markup, kilat, atau nego.
  const pickup = input.pickup === true && kind !== "store"
  if (!pickup && !(ZONES as readonly string[]).includes(zone)) return { ok: false, status: 400, error: "Pilih zona pengiriman" }
  let rate: any = pickup ? { id: null, carrier: "Ambil sendiri", service: "", base_idr: 0, per_unit_idr: 0, etd_min_days: 0, etd_max_days: 0, zone: zone || "DIY" } : null
  if (!pickup && isUuid(input.shippingRateId)) {
    const { data: r } = await db.from("merch_shipping_rates").select("*")
      .eq("id", input.shippingRateId).eq("zone", zone).eq("active", true).maybeSingle()
    rate = r
  }
  if (!rate && !pickup) {
    const { data: rs } = await db.from("merch_shipping_rates").select("*").eq("zone", zone).eq("active", true)
      .order("base_idr", { ascending: true }).limit(1)
    rate = (rs || [])[0] || null
  }
  if (!rate) return { ok: false, status: 409, error: "Ongkir untuk zona ini belum tersedia" }
  const shippingIdr = Number(rate.base_idr) + Number(rate.per_unit_idr) * inputQty

  // Sponsor subsidy (approved proposal only; one approved subsidy per order)
  let sponsorIdr = 0
  let sponsorPlacement = ""
  let sponsorPayerId: string | null = null
  if (input.sponsorProposalId) {
    if (!isUuid(input.sponsorProposalId)) return { ok: false, status: 400, error: "Proposal sponsor tidak valid" }
    const { data: prop } = await db.from("merch_sponsor_proposals").select("*").eq("id", input.sponsorProposalId).maybeSingle()
    if (!prop || prop.status !== "approved") return { ok: false, status: 409, error: "Subsidi sponsor belum disetujui" }
    if (prop.order_id) return { ok: false, status: 409, error: "Subsidi sudah dipakai pesanan lain" }
    const { data: sp } = await db.from("merch_sponsors").select("id,status,owner_id").eq("id", prop.sponsor_id).maybeSingle()
    if (!sp || sp.status !== "approved") return { ok: false, status: 409, error: "Sponsor belum terverifikasi" }
    if (sp.owner_id === userId) return { ok: false, status: 409, error: "Sponsor tidak dapat mensubsidi pesanannya sendiri" }
    sponsorPayerId = sp.owner_id
    if (team && prop.team_id && prop.team_id !== team.id) return { ok: false, status: 409, error: "Proposal untuk tim lain" }
    if (prop.team_id && kind !== "team") return { ok: false, status: 409, error: "Proposal khusus tim" }
    const gross = subtotalIdr - discountIdr + shippingIdr + rushIdr + surchargeIdr
    if (prop.subsidy_idr >= gross) return { ok: false, status: 409, error: "Subsidi melebihi nilai pesanan" }
    sponsorIdr = Number(prop.subsidy_idr)
    sponsorPlacement = prop.placement
  }
  const totalIdr = subtotalIdr - discountIdr + shippingIdr + rushIdr + surchargeIdr

  let parts: QuotePart[]
  try {
    if (kind === "team") {
      parts = splitTeamParts(team, members, totalIdr, sponsorIdr, sponsorPayerId)
    } else {
      parts = [
        ...(sponsorIdr > 0 ? [{ part_key: "sponsor", payer_label: "Sponsor", amount_idr: sponsorIdr, payer_user_id: sponsorPayerId }] : []),
        { part_key: "buyer", payer_label: "Pembeli", amount_idr: totalIdr - sponsorIdr },
      ]
    }
  } catch (e: any) {
    return { ok: false, status: 409, error: e.message || "Pembagian tagihan tidak valid" }
  }
  if (!parts.length || parts.some(p => !Number.isInteger(p.amount_idr) || p.amount_idr <= 0)) {
    return { ok: false, status: 500, error: "Rincian porsi tagihan tidak valid" }
  }
  if (parts.reduce((s, p) => s + p.amount_idr, 0) !== totalIdr) {
    return { ok: false, status: 500, error: "Total porsi tidak sama dengan total pesanan" }
  }

  // Immutable approval-bound spec
  const snapshotSpec: Record<string, unknown> = {
    ...designSpec,
    qty: inputQty,
    size,
    roster: kind === "team" ? members.map(m => ({
      name: m.display_name, number: m.number || "", size: m.size, qty: m.qty,
    })) : orderRoster,
    team_id: team?.id || null, team_name: team?.name || null, payer_mode: team?.payer_mode || null,
    store_slug: store?.slug || null, store_product_id: storeProduct?.id || null,
    vendor: {
      id: vendor.id, name: vendor.name, lead_days: service.lead_days, sku: service.sku,
      service_id: service.id,
    },
    shipping: {
      zone: zone || "DIY", pickup, carrier: rate.carrier, service: rate.service,
      base_idr: rate.base_idr, per_unit_idr: rate.per_unit_idr, id: rate.id,
      ...(destination ? { destination } : {}),
    },
    pricing: {
      unit_idr: unitIdr, subtotal_idr: subtotalIdr, discount_idr: discountIdr,
      ...(priceRes ? { partner_unit_idr: priceRes.partner_unit_idr, partner_goods_idr: priceRes.partner_goods_idr + followupPartIdr, platform_idr: priceRes.platform_idr, markup_pct: markupPct, price_source: priceRes.source } : {}),
      shipping_idr: shippingIdr, rush_idr: rushIdr, surcharge_idr: surchargeIdr, total_idr: totalIdr,
      cost_idr: tierUnitIdr(Number(service.unit_idr), service.tiers, inputQty),
    },
    price: priceMeta,
    schedule: { promised_days: promisedDays, rush: rushIdr > 0, negotiation_id: negotiationId, needed_by: neededBy, followup_of: isFollowup ? String(input.followupOf) : null },
    sponsor: sponsorIdr > 0 ? { proposal_id: input.sponsorProposalId, amount_idr: sponsorIdr, placement: sponsorPlacement } : null,
    parts: parts.map(p => ({ part_key: p.part_key, payer_label: p.payer_label, amount_idr: p.amount_idr, payer_user_id: p.payer_user_id || null })),
  }
  const specHash = await sha256Hex(stableStringify(snapshotSpec))

  if (kind === "team") {
    if (opts.internalProbe) return { ok: true, quote: { spec: snapshotSpec, spec_hash: specHash }, approval_hash: specHash }
    if (!team.approved_at || team.approval_hash !== specHash) {
      return {
        ok: false, status: 409,
        error: "Persetujuan ketua diperlukan untuk harga dan rekap terbaru",
        details: { approvalHash: specHash },
        approval_hash: specHash,
      }
    }
  } else if (opts.internalProbe) {
    return { ok: true, quote: { spec: snapshotSpec, spec_hash: specHash }, approval_hash: specHash }
  }

  // Persist the design (and immutable revision) for inline single orders before quoting.
  if (!design && kind === "single") {
    const name = `Pesanan ${new Date().toISOString().slice(0, 10)}`
    const { data: created, error: de } = await db.from("merch_designs").insert({
      owner_id: userId, name, product, template: Number(spec.template), colors: spec.colors,
      font: Number(spec.font), collar: spec.collar, sleeve: spec.sleeve,
      name_text: spec.name || "", number_text: spec.number || "", position: Number(spec.position),
      status: "saved",
    }).select("*").single()
    if (de || !created) return { ok: false, status: 500, error: "Gagal menyimpan desain pesanan" }
    design = created as DesignRow
    const revSpec = {
      product: design.product, template: design.template, colors: design.colors, font: design.font,
      collar: design.collar, sleeve: design.sleeve, name: design.name_text, number: design.number_text,
      position: design.position, logo: null,
    }
    const revSum = await sha256Hex(stableStringify(revSpec))
    await db.from("merch_design_revisions").insert({
      design_id: design.id, revision: 1, spec: revSpec, checksum: revSum, created_by: userId,
    })
    designSpec.design_id = design.id
    designSpec.revision = 1
    designSpec.design_checksum = revSum
    snapshotSpec.design_id = design.id
    snapshotSpec.revision = 1
    snapshotSpec.design_checksum = revSum
  }
  const finalHash = await sha256Hex(stableStringify(snapshotSpec))
  if (kind === "team" && !opts.internalProbe && team.approval_hash !== finalHash) {
    return {
      ok: false, status: 409, error: "Data tim berubah. Minta persetujuan ulang.",
      details: { approvalHash: finalHash }, approval_hash: finalHash,
    }
  }
  const expiresAt = new Date(Math.min(Date.now() + 15 * 60_000, new Date(slot.valid_until).getTime())).toISOString()
  const row = {
    buyer_id: userId, kind, design_id: design?.id ?? null, design_revision: design?.revision ?? 1,
    team_id: team?.id ?? null, service_id: service.id, slot_id: slot.id, shipping_rate_id: rate.id ?? null,
    qty: inputQty, unit_idr: unitIdr, subtotal_idr: subtotalIdr, shipping_idr: shippingIdr,
    discount_idr: discountIdr, sponsor_idr: sponsorIdr, rush_idr: rushIdr, surcharge_idr: surchargeIdr, needed_by: neededBy,
    followup_of: isFollowup ? String(input.followupOf) : null, promised_days: promisedDays,
    negotiation_id: negotiationId, total_idr: totalIdr, parts,
    spec: snapshotSpec, spec_hash: finalHash, status: "open", expires_at: expiresAt,
  }
  const { data: quote, error } = await db.from("merch_quotes").insert(row).select("*").single()
  if (error || !quote) return { ok: false, status: 500, error: "Gagal membuat penawaran" }
  return {
    ok: true,
    approval_hash: finalHash,
    quote: {
      ...quote,
      vendor,
      shipping_label: `${rate.carrier} ${rate.service}`,
      etc_min_days: rate.etd_min_days + Number(service.lead_days),
      etc_max_days: rate.etd_max_days + Number(service.lead_days),
      unavailable_reason: null,
    },
  }
}

export function rosterQtyOk(members: RosterRow[], target: number) {
  return members.reduce((s, m) => s + m.qty, 0) <= target &&
    members.every(m => m.qty >= 1 && m.qty <= MAX_MEMBER_QTY)
}
