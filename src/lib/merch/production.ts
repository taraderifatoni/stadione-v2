import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { audit, isUuid, sha256Hex, stableStringify } from "./http"
import { csvDocument } from "./csv"

export const QC_KEYS = ["qty_size", "name_number", "logo_color_stitch"] as const

const REQUIRED_ART_PANELS = "pola panel mitra untuk cetak penuh belum tersedia; desain perlu disesuaikan bersama pembuat sebelum dicetak"
const REQUIRED_MESH = "mesh UV / pola panel vendor yang disetujui belum tersedia"

/**
 * Generate the private production packet for a paid order after proof approval.
 * Missing vendor data blocks production instead of fabricating specifications.
 */
export async function generateProductionPacket(orderId: string, actorId: string) {
  if (!isUuid(orderId)) return { ok: false as const, status: 400, error: "Pesanan tidak valid" }
  const db = createAdminClient()
  const { data: order } = await db.from("merch_orders").select("*").eq("id", orderId).maybeSingle()
  if (!order) return { ok: false as const, status: 404, error: "Pesanan tidak ditemukan" }
  if (order.state !== "paid") return { ok: false as const, status: 409, error: "Pesanan belum lunas" }
  const spec = order.snapshot?.design || order.snapshot || {}
  const blocked: string[] = []

  const designId = order.design_id || spec.design_id
  if (!designId) blocked.push("revisi desain")
  let revision = null as any
  if (designId) {
    const { data: rev } = await db.from("merch_design_revisions")
      .select("id,revision,checksum,spec").eq("design_id", designId)
      .eq("revision", order.design_revision || spec.revision || 1).maybeSingle()
    if (!rev) blocked.push("revisi desain tersimpan")
    else {
      revision = rev
      if (rev.checksum !== spec.design_checksum) blocked.push("checksum revisi desain")
    }
  }

  const serviceId = spec.vendor?.service_id || order.snapshot?.vendor?.service_id
  const vendorIdGuess = typeof order.snapshot?.vendor === "string" ? order.snapshot.vendor : spec.vendor?.id
  const service = serviceId
    ? (await db.from("merch_vendor_services").select("*").eq("id", serviceId).maybeSingle()).data
    : (await db.from("merch_vendor_services").select("*").eq("category", spec.product)
        .eq("vendor_id", vendorIdGuess || "").eq("active", true).limit(1).maybeSingle()).data
  const profile = service?.production_profile || {}
  if (!profile.fabric) blocked.push("jenis kain")
  if (!profile.color_profile) blocked.push("profil warna vendor")
  if (!(Number(profile.bleed_mm) >= 2)) blocked.push("bleed minimal 2 mm")
  if (!(Number(profile.dpi) >= 150)) blocked.push("DPI cetak minimal 150")
  if (profile.font_outlined !== true) blocked.push("konversi font ke outline")
  if (profile.sample_approved !== true) blocked.push("persetujuan sampel fisik")
  if (!Array.isArray(profile.qc_checklist) || !QC_KEYS.every(k => profile.qc_checklist.includes(k))) {
    blocked.push("checklist QC vendor")
  }

  const vendorId = service?.vendor_id || order.snapshot?.vendor_id || vendorIdGuess
  const { data: mesh } = await db.from("merch_vendor_meshes").select("mesh,uv_version")
    .eq("vendor_id", vendorId).eq("category", spec.product).eq("template", Number(spec.template))
    .eq("approved", true).order("updated_at", { ascending: false }).limit(1).maybeSingle()
  // Desain studio baru dicetak penuh. Pola untuk motif lama (template 0) tidak berlaku bagi desain ini.
  if (spec.art) blocked.push(REQUIRED_ART_PANELS)
  else if (!mesh) blocked.push(REQUIRED_MESH)

  let logoSource: unknown = "Tanpa logo"
  const logoRef = spec.logo
  if (logoRef && logoRef.asset_id) {
    const { data: asset } = await db.from("merch_assets")
      .select("id,owner_id,checksum,mime,width,height,byte_size").eq("id", logoRef.asset_id).maybeSingle()
    if (!asset || asset.owner_id !== order.buyer_id || asset.checksum !== logoRef.checksum) {
      blocked.push("sumber logo privat")
    } else {
      logoSource = {
        asset_id: asset.id, mime: asset.mime, width: asset.width, height: asset.height,
        byte_size: asset.byte_size, checksum: asset.checksum,
      }
    }
  }

  const artAssets = Array.isArray(spec.art_assets) ? spec.art_assets as any[] : []
  if (artAssets.length) {
    const { data: rows } = await db.from("merch_assets").select("id,checksum").in("id", artAssets.map(a => a.asset_id))
    const intact = artAssets.every(a => ((rows || []) as any[]).some(r => r.id === a.asset_id && r.checksum === a.checksum))
    if (!intact) blocked.push("sumber gambar desain")
  }

  const roster = Array.isArray(spec.roster) && spec.roster.length
    ? spec.roster
    : [{ name: spec.name || "", number: spec.number || "", size: spec.size || "L", qty: Number(spec.qty) || 1 }]
  const sizes = [...new Set((roster as any[]).map((r: any) => r.size).filter(Boolean))]
  if (!sizes.length) blocked.push("ukuran personalisasi")
  if (!roster.length) blocked.push("daftar personalisasi")

  const deadline = new Date(Date.now() + (Number(service?.lead_days) || 14) * 86_400_000).toISOString()
  const panels = sizes.map(size => ({
    size,
    qty: (roster as any[]).filter((r: any) => r.size === size).reduce((s: number, r: any) => s + (Number(r.qty) || 1), 0),
    panel_source: mesh && !spec.art ? `vendor-mesh:${mesh.uv_version}` : null,
  }))

  const packetSpec = {
    order_id: order.id,
    design_id: designId || null,
    design_revision: revision?.revision ?? order.design_revision ?? null,
    design_checksum: revision?.checksum ?? spec.design_checksum ?? null,
    product: spec.product,
    template: Number(spec.template),
    colors: spec.colors,
    fabric: profile.fabric || null,
    color_profile: profile.color_profile || null,
    bleed_mm: profile.bleed_mm ?? null,
    dpi: profile.dpi ?? null,
    font: { id: Number(spec.font) || 0, outlined: profile.font_outlined === true },
    logo_source: logoSource,
    sponsor_placement: spec.sponsor?.placement || null,
    panels,
    personalization: roster,
    deadline,
    qc_checklist: Array.isArray(profile.qc_checklist) ? profile.qc_checklist : [],
    csv_columns: ["nama", "nomor", "ukuran", "jumlah"],
    ...(spec.art ? { art: spec.art, art_assets: artAssets } : {}),
    mesh: mesh && !spec.art ? { uv_version: mesh.uv_version } : null,
  }
  const checksum = await sha256Hex(stableStringify(packetSpec))
  const csv = csvDocument([
    ["Paket produksi (bukan pola potong)", "Stadione Merch", order.id],
    ["Checksum", checksum],
    ["Nama", "Nomor", "Ukuran", "Jumlah"],
    ...(roster as any[]).map((r: any) => [r.name, r.number, r.size, r.qty]),
  ])
  const { error } = await db.from("merch_production_packets").upsert({
    order_id: order.id, checksum, spec: packetSpec, csv,
    blocked_reason: blocked.join("; "), generated_by: actorId,
    generated_at: new Date().toISOString(),
  }, { onConflict: "order_id" })
  if (error) return { ok: false as const, status: 500, error: "Gagal menyimpan paket produksi" }
  await audit(actorId, "system", "production_packet", "merch_production_packets", order.id, {
    block: blocked.length > 0, blocked_reason: blocked.join("; "),
  })
  return { ok: true as const, checksum, blocked_reason: blocked.join("; "), spec: packetSpec, csv }
}

export async function getPacket(orderId: string) {
  const db = createAdminClient()
  const { data } = await db.from("merch_production_packets").select("*").eq("order_id", orderId).maybeSingle()
  return data
}

export function parseAdvanceError(message: string) {
  if (/dispute hold/i.test(message)) return "Sengketa terbuka menahan produksi"
  if (/proof not approved/i.test(message)) return "Persetujuan proof pembeli belum ada"
  if (/production packet incomplete/i.test(message)) return "Paket produksi belum lengkap"
  if (/parts not reconciled/i.test(message)) return "Porsi pembayaran belum cocok dengan total"
  if (/ledger mismatch/i.test(message)) return "Ledger pembayaran belum terekonsiliasi"
  if (/qc incomplete/i.test(message)) return "Tiga pemeriksaan QC belum lulus"
  if (/tracking required/i.test(message)) return "Kurir dan nomor resi wajib diisi"
  if (/refunded order cannot ship/i.test(message)) return "Pesanan dengan refund tidak dapat dikirim"
  if (/forbidden/i.test(message)) return "Tidak berwenang atas pesanan vendor ini"
  if (/invalid transition/i.test(message)) return "Transisi status tidak diizinkan"
  if (/payment not settled/i.test(message)) return "Pembayaran belum lunas"
  return "Transisi produksi ditolak"
}
