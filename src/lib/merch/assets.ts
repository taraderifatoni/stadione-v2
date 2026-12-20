import "server-only"
import { createHash } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"
import { ALLOWED_LOGO_MIME, MAX_LOGO_BYTES } from "./catalog"
import { isUuid } from "./http"

export interface ImageProbe {
  mime: "image/png" | "image/jpeg" | "image/webp"
  width: number
  height: number
}

/** Verify actual MIME from magic bytes + extract dimensions (never trust filename/MIME). */
export function probeImage(bytes: Uint8Array): ImageProbe | null {
  const len = bytes.length
  if (len < 16) return null
  // PNG
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (pngSig.every((b, i) => bytes[i] === b)) {
    if (len < 24) return null
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = dv.getUint32(16, false)
    const height = dv.getUint32(20, false)
    if (width < 1 || height < 1 || width > 20000 || height > 20000) return null
    return { mime: "image/png", width, height }
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 9 < len) {
      if (bytes[i] !== 0xff) { i++; continue }
      const marker = bytes[i + 1]
      if (marker === 0xff) { i++; continue }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
      const segLen = (bytes[i + 2] << 8) | bytes[i + 3]
      if (segLen < 2) break
      const isSOF = (marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)
      if (isSOF && i + 8 < len) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6]
        const width = (bytes[i + 7] << 8) | bytes[i + 8]
        if (width < 1 || height < 1 || width > 20000 || height > 20000) return null
        return { mime: "image/jpeg", width, height }
      }
      i += 2 + segLen
    }
    return null
  }
  // WebP
  const ascii = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b))
  if (len >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    const fourcc = ascii(12, 16)
    if (fourcc === "VP8X" && len >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16))
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16))
      if (width < 1 || height < 1 || width > 20000 || height > 20000) return null
      return { mime: "image/webp", width, height }
    }
    if (fourcc === "VP8 " && len >= 30) {
      const width = ((bytes[26] | (bytes[27] << 8)) & 0x3fff)
      const height = ((bytes[28] | (bytes[29] << 8)) & 0x3fff)
      if (width < 1 || height < 1 || width > 20000 || height > 20000) return null
      return { mime: "image/webp", width, height }
    }
    if (fourcc === "VP8L" && len >= 25) {
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24)
      const width = (bits & 0x3fff) + 1
      const height = ((bits >> 14) & 0x3fff) + 1
      if (width < 1 || height < 1 || width > 20000 || height > 20000) return null
      return { mime: "image/webp", width, height }
    }
  }
  return null
}

export async function storeAsset(input: {
  ownerId: string; bytes: Uint8Array; kind: "logo_original" | "logo_preview" | "proof_image"
  filename: string; contrast?: number; licenseAttested: boolean
}) {
  if (!input.licenseAttested) return { ok: false as const, error: "Konfirmasi hak penggunaan logo diperlukan" }
  if (input.bytes.length < 1 || input.bytes.length > MAX_LOGO_BYTES) {
    return { ok: false as const, error: "Ukuran logo maksimal 5 MB" }
  }
  const probe = probeImage(input.bytes)
  if (!probe || !(ALLOWED_LOGO_MIME as readonly string[]).includes(probe.mime)) {
    return { ok: false as const, error: "File gambar harus PNG, JPEG, atau WebP asli (bukan SVG)" }
  }
  const checksum = createHash("sha256").update(input.bytes).digest("hex")
  const maxSide = Math.max(probe.width, probe.height)
  const lowRes = maxSide < 400
  const metrics: Record<string, unknown> = {
    megapixels: Math.round((probe.width * probe.height) / 10000) / 100,
    print_ok_30cm: probe.width >= 1181 && probe.height >= 1181,
    sharpness: lowRes ? "rendah" : maxSide < 1000 ? "sedang" : "tinggi",
    low_res_warning: lowRes,
    contrast: typeof input.contrast === "number" && Number.isFinite(input.contrast)
      ? Math.max(1, Math.min(21, Math.round(input.contrast * 100) / 100)) : null,
  }
  const db = createAdminClient()
  const hex = "\\x" + Buffer.from(input.bytes).toString("hex")
  const { data, error } = await db.from("merch_assets").insert({
    owner_id: input.ownerId, kind: input.kind, filename: input.filename.slice(0, 120),
    mime: probe.mime, bytes: hex, byte_size: input.bytes.length,
    width: probe.width, height: probe.height, checksum, metrics,
  }).select("id,kind,filename,mime,byte_size,width,height,checksum,metrics,created_at").maybeSingle()
  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      const { data: existing } = await db.from("merch_assets")
        .select("id,kind,filename,mime,byte_size,width,height,checksum,metrics,created_at")
        .eq("owner_id", input.ownerId).eq("checksum", checksum).eq("kind", input.kind).maybeSingle()
      if (existing) return { ok: true as const, asset: existing, duplicate: true }
    }
    return { ok: false as const, error: "Gagal menyimpan aset" }
  }
  if (!data) return { ok: false as const, error: "Gagal menyimpan aset" }
  return { ok: true as const, asset: data, duplicate: false }
}

export async function loadAsset(id: string) {
  if (!isUuid(id)) return null
  const db = createAdminClient()
  const { data } = await db.from("merch_assets")
    .select("id,owner_id,kind,filename,mime,bytes,byte_size,width,height,checksum,metrics").eq("id", id).maybeSingle()
  return data as (Record<string, any> & { bytes: string | Uint8Array }) | null
}

export function assetBytes(raw: string | Uint8Array): Buffer {
  if (raw instanceof Uint8Array) return Buffer.from(raw)
  if (raw.startsWith("\\x")) return Buffer.from(raw.slice(2), "hex")
  if (/^[0-9a-fA-F]+$/.test(raw) && raw.length % 2 === 0) return Buffer.from(raw, "hex")
  return Buffer.from(raw, "base64")
}
