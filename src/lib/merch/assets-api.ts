import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, isUuid, json, readJson, sameOrigin } from "./http"
import { sessionContext } from "./roles"
import { loadAsset, storeAsset } from "./assets"

export async function handleAssetUpload(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Origin tidak diizinkan")
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!(await allowRate(`asset:${ctx.user.id}`, 20, 300))) return fail(429, "Terlalu banyak unggahan")
  const parsed = await readJson(req, 8 * 1024 * 1024)
  if (!parsed.ok) return parsed.response
  const input = parsed.value as Record<string, unknown>
  if (Object.keys(input).some(k => !["data", "filename", "kind", "contrast", "licenseAttested"].includes(k))) {
    return fail(400, "Field tidak dikenal")
  }
  if (typeof input.data !== "string") return fail(400, "Data gambar diperlukan")
  const comma = input.data.startsWith("data:") ? input.data.indexOf(",") : -1
  const raw = input.data.startsWith("data:") ? input.data.slice(comma + 1) : input.data
  if (comma >= 0 && !/^data:image\/(png|jpeg|webp);base64,/i.test(input.data)) {
    return fail(415, "Hanya PNG, JPEG, atau WebP")
  }
  let bytes: Buffer
  try { bytes = Buffer.from(raw, "base64") } catch { return fail(400, "Base64 tidak valid") }
  if (!bytes.length) return fail(400, "File kosong")
  const kind = input.kind === "proof_image" ? "proof_image" : input.kind === "logo_preview" ? "logo_preview" : "logo_original"
  const saved = await storeAsset({
    ownerId: ctx.user.id, bytes, kind,
    filename: String(input.filename || "logo").slice(0, 120),
    contrast: typeof input.contrast === "number" ? input.contrast : undefined,
    licenseAttested: input.licenseAttested === true,
  })
  if (!saved.ok) return fail(saved.error.includes("hak") ? 400 : 415, saved.error)
  await audit(ctx.user.id, "buyer", "asset_upload", "merch_assets", String(saved.asset.id), {
    mime: saved.asset.mime, byte_size: saved.asset.byte_size, kind,
  })
  return json({ ok: true, asset: saved.asset, duplicate: saved.duplicate }, saved.duplicate ? 200 : 201)
}

export async function handleAssetGet(id: string, userId: string | null, isAdmin: boolean) {
  if (!userId) return fail(401, "Masuk terlebih dahulu")
  if (!isUuid(id)) return fail(400, "Aset tidak valid")
  const asset = await loadAsset(id)
  if (!asset) return fail(404, "Aset tidak ditemukan")
  if (asset.owner_id !== userId && !isAdmin) return fail(404, "Aset tidak ditemukan")
  const db = createAdminClient()
  const { assetBytes } = await import("./assets")
  const buf = assetBytes(asset.bytes as any)
  void db
  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(buf.length),
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${String(asset.filename || "asset").replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
    },
  })
}
