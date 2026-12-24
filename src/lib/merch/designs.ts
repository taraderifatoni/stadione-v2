import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { fail, json, sameOrigin, readJson, allowRate, audit } from "./http"
import { sessionContext } from "./roles"
import { validateDesignFields } from "./pricing"
import { sha256Hex, stableStringify } from "./http"
import { isUuid } from "./http"
import { artAssetIds, isArtProduct, validateArt, type ArtSpec } from "./art/spec"

export async function handleDesignsGet() {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const { data: designs } = await db.from("merch_designs")
    .select("id,name,product,template,colors,logo_asset_id,font,collar,sleeve,name_text,number_text,position,art,base_design_id,variant_label,revision,status,created_at,updated_at")
    .eq("owner_id", ctx.user.id).order("updated_at", { ascending: false }).limit(100)
  return json({ ok: true, designs: designs || [] })
}

export async function handleDesignSave(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!(await allowRate(`design:${ctx.user.id}`, 60, 300))) return fail(429, "Terlalu sering menyimpan desain")
  const parsed = await readJson(req, 16384)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  const allowed = ["id", "name", "product", "template", "colors", "logoAssetId", "font", "collar", "sleeve",
    "name_text", "number_text", "position", "baseDesignId", "variantLabel", "input", "art"]
  if (Object.keys(input).some(k => !allowed.includes(k))) return fail(400, "Field tidak dikenal")
  const raw = (input.input && typeof input.input === "object" ? input.input : input) as Record<string, unknown>
  const merged = {
    product: raw.product ?? input.product, template: raw.template ?? input.template,
    colors: raw.colors ?? input.colors, font: raw.font ?? input.font,
    collar: raw.collar ?? input.collar, sleeve: raw.sleeve ?? input.sleeve,
    name: raw.name ?? input.name_text ?? raw.name_text,
    number: raw.number ?? input.number_text ?? raw.number_text,
    position: raw.position ?? input.position,
  }
  const v = validateDesignFields(merged)
  if (v.errors.length) return fail(400, v.errors[0], { details: v.errors })
  const logoAssetId = (input.logoAssetId ?? raw.logoAssetId) as string | null | undefined
  const db = createAdminClient()
  let asset: any = null
  if (logoAssetId) {
    if (!isUuid(logoAssetId)) return fail(400, "Aset logo tidak valid")
    const { data } = await db.from("merch_assets").select("id,owner_id,kind,checksum,mime,width,height").eq("id", logoAssetId).maybeSingle()
    if (!data || data.owner_id !== ctx.user.id) return fail(403, "Aset logo bukan milik akun ini")
    if (!["logo_original", "logo_preview"].includes(data.kind)) return fail(400, "Jenis aset tidak sesuai")
    asset = data
  }
  // Studio baru: `art` divalidasi penuh dan semua gambarnya harus milik akun ini.
  let art: ArtSpec | null = null
  const artAssets: Array<{ asset_id: string; checksum: string; mime: string; width: number; height: number }> = []
  if (input.art != null) {
    if (!isArtProduct(v.value.product)) return fail(400, "Kategori ini belum memakai studio baru")
    const a = validateArt(input.art)
    if (!a.ok) return fail(400, a.error)
    art = a.value
    const ids = artAssetIds(art)
    if (ids.length) {
      const { data: rows } = await db.from("merch_assets").select("id,owner_id,kind,checksum,mime,width,height").in("id", ids)
      for (const id of ids) {
        const row = ((rows || []) as any[]).find(r => r.id === id)
        if (!row || row.owner_id !== ctx.user.id) return fail(403, "Gambar desain bukan milik akun ini")
        if (!["logo_original", "logo_preview"].includes(row.kind)) return fail(400, "Jenis gambar tidak sesuai")
        artAssets.push({ asset_id: row.id, checksum: row.checksum, mime: row.mime, width: row.width, height: row.height })
      }
    }
  }
  const name = String(input.name ?? raw.name ?? "Desain tanpa nama").trim().slice(0, 80) || "Desain tanpa nama"
  const baseDesignId = isUuid(input.baseDesignId) ? input.baseDesignId as string : null
  if (baseDesignId) {
    const { data: base } = await db.from("merch_designs").select("id,owner_id").eq("id", baseDesignId).maybeSingle()
    if (!base || base.owner_id !== ctx.user.id) return fail(403, "Desain dasar bukan milik akun ini")
  }
  const variantLabel = String(input.variantLabel || "").slice(0, 24)
  const revSpec = {
    product: v.value.product, template: v.value.template, colors: v.value.colors,
    font: v.value.font, collar: v.value.collar, sleeve: v.value.sleeve,
    name: v.value.name, number: v.value.number, position: v.value.position,
    logo: asset ? { asset_id: asset.id, checksum: asset.checksum, mime: asset.mime, width: asset.width, height: asset.height } : null,
    // Hanya ditulis untuk desain studio baru supaya checksum revisi lama tidak berubah.
    ...(art ? { art, art_assets: artAssets } : {}),
  }
  const checksum = await sha256Hex(stableStringify(revSpec))
  let designId = isUuid(input.id) ? input.id as string : null
  let revision = 1
  if (designId) {
    const { data: existing } = await db.from("merch_designs").select("*").eq("id", designId).maybeSingle()
    if (!existing) return fail(404, "Desain tidak ditemukan")
    if (existing.owner_id !== ctx.user.id) return fail(403, "Desain milik akun lain")
    const changed = existing.product !== v.value.product || existing.template !== v.value.template ||
      JSON.stringify(existing.colors) !== JSON.stringify(v.value.colors) || existing.font !== v.value.font ||
      existing.collar !== v.value.collar || existing.sleeve !== v.value.sleeve ||
      existing.name_text !== v.value.name || existing.number_text !== v.value.number ||
      existing.position !== v.value.position || (existing.logo_asset_id || null) !== (asset?.id || null) ||
      stableStringify(existing.art ?? null) !== stableStringify(art)
    revision = changed ? existing.revision + 1 : existing.revision
    const { error } = await db.from("merch_designs").update({
      name, product: v.value.product, template: v.value.template, colors: v.value.colors,
      logo_asset_id: asset?.id ?? null, font: v.value.font, collar: v.value.collar,
      sleeve: v.value.sleeve, name_text: v.value.name, number_text: v.value.number,
      position: v.value.position, art, base_design_id: baseDesignId, variant_label: variantLabel,
      revision, status: "saved", updated_at: new Date().toISOString(),
    }).eq("id", designId).eq("owner_id", ctx.user.id)
    if (error) return fail(500, "Gagal memperbarui desain")
    if (!changed) {
      const { data: hasRev } = await db.from("merch_design_revisions").select("id")
        .eq("design_id", designId).eq("revision", revision).maybeSingle()
      if (hasRev) return json({ ok: true, designId, revision, checksum, unchanged: true })
    }
  } else {
    const { data: created, error } = await db.from("merch_designs").insert({
      owner_id: ctx.user.id, name, product: v.value.product, template: v.value.template,
      colors: v.value.colors, logo_asset_id: asset?.id ?? null, font: v.value.font,
      collar: v.value.collar, sleeve: v.value.sleeve, name_text: v.value.name,
      number_text: v.value.number, position: v.value.position, art,
      base_design_id: baseDesignId, variant_label: variantLabel, revision: 1, status: "saved",
    }).select("id").maybeSingle()
    if (error || !created) return fail(500, "Gagal menyimpan desain")
    designId = created.id
  }
  if (!designId) return fail(500, "Gagal menyimpan desain")
  const { error: re } = await db.from("merch_design_revisions").upsert({
    design_id: designId, revision, spec: revSpec, checksum, created_by: ctx.user.id,
  }, { onConflict: "design_id,revision" })
  if (re) return fail(500, "Gagal menyimpan revisi desain")
  await audit(ctx.user.id, "buyer", "design_save", "merch_designs", designId, { revision })
  return json({ ok: true, designId, revision, checksum })
}

export async function handleDesignGet(id: string) {
  if (!isUuid(id)) return fail(400, "Desain tidak valid")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const db = createAdminClient()
  const { data: design } = await db.from("merch_designs").select("*").eq("id", id).maybeSingle()
  if (!design) return fail(404, "Desain tidak ditemukan")
  if (design.owner_id !== ctx.user.id) return fail(404, "Desain tidak ditemukan")
  const { data: rev } = await db.from("merch_design_revisions").select("revision,spec,checksum,created_at")
    .eq("design_id", id).eq("revision", design.revision).maybeSingle()
  let logo = null
  if (design.logo_asset_id) {
    const { data: asset } = await db.from("merch_assets")
      .select("id,checksum,mime,width,height,byte_size,metrics").eq("id", design.logo_asset_id).maybeSingle()
    if (asset) logo = asset
  }
  return json({ ok: true, design, revision: rev || null, logo })
}
