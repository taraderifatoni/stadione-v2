import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

/**
 * Nomor rekening disimpan terenkripsi (AES-256-GCM). Kunci 32 byte ada di variabel lingkungan
 * PAYOUT_ENCRYPTION_KEY (64 karakter heksadesimal atau base64) dan TIDAK ada di database, jadi salinan
 * database saja tidak cukup untuk membaca nomor. Tanpa kunci, penyimpanan ditolak (gagal tertutup).
 */
const PREFIX = "enc:v1:"

function key(): Buffer {
  const raw = (process.env.PAYOUT_ENCRYPTION_KEY || "").trim()
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64")
  if (buf.length !== 32) throw new Error("PAYOUT_ENCRYPTION_KEY harus 32 byte (64 heksadesimal atau base64)")
  return buf
}

export const payoutKeyConfigured = () => { try { key(); return true } catch { return false } }

export function encryptAccountNumber(plain: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv("aes-256-gcm", key(), iv)
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()])
  return `${PREFIX}${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${ct.toString("base64")}`
}

/** Nilai tanpa awalan dianggap data lama (teks biasa) dan dikembalikan apa adanya. */
export function decryptAccountNumber(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored
  const [iv, tag, ct] = stored.slice(PREFIX.length).split(".").map((p) => Buffer.from(p, "base64"))
  const d = createDecipheriv("aes-256-gcm", key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8")
}
