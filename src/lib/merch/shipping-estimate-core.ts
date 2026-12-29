// Bagian murni dari estimasi ongkir: berat, pencocokan kota, dan membaca jawaban kurir. Mudah diuji tanpa jaringan.

/** Perkiraan berat per jersey/produk dalam gram. Hanya untuk estimasi; ongkir pasti dikonfirmasi sebelum bayar. */
export const ITEM_GRAMS: Record<string, number> = { atasan: 250, setelan: 400, jaket: 500, jogger: 350, hoodie: 600 }
export const PACKING_GRAMS = 200
export const COURIERS = ["jne", "sicepat", "jnt"] as const

/** Berat dibulatkan ke atas per kilogram, seperti kurir menghitung. */
export function parcelGrams(item: string, qty: number): number {
  const each = ITEM_GRAMS[item] ?? ITEM_GRAMS.atasan
  const raw = each * Math.max(1, Math.floor(qty)) + PACKING_GRAMS
  return Math.ceil(raw / 1000) * 1000
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim()
/** "Kabupaten Sleman" -> "sleman"; "Kota Yogyakarta" -> "yogyakarta". */
export const cityKey = (city: string) => norm(city.replace(/^(Kabupaten|Kota Administrasi|Kota)\s+/i, ""))
const provKey = (p: string) => norm(p.replace("Daerah Khusus Ibukota", "DKI").replace("Daerah Istimewa", "DI")).replace(/^dki jakarta$/, "dki jakarta")

export interface DestRow { id: number; province_name?: string; city_name?: string; district_name?: string; label?: string }

/** Pilih baris tujuan yang cocok dengan provinsi dan kota; null bila tidak yakin (lebih baik tanpa estimasi daripada salah kota). */
export function pickDestination(rows: unknown, province: string, city: string): number | null {
  if (!Array.isArray(rows)) return null
  const ck = cityKey(city), pk = provKey(province)
  const wantKota = /^kota\b/i.test(city)
  const ok = (rows as DestRow[]).filter(r => r && Number.isInteger(r.id) && norm(r.city_name || "") .includes(ck) && provKey(r.province_name || "") === pk)
  if (!ok.length) return null
  // Kota dan kabupaten bisa bernama sama (mis. "Kediri"); utamakan yang awalannya cocok.
  const pref = ok.find(r => /^kota\b/i.test(r.city_name || "") === wantKota) || ok[0]
  return pref.id
}

export interface CostRow { code?: string; name?: string; service?: string; cost?: number; etd?: string }
export interface Estimate { idr: number; courier: string; service: string; etd: string }

/** Ambil opsi termurah yang wajar dari jawaban hitung ongkir. */
export function pickCheapest(data: unknown): Estimate | null {
  if (!Array.isArray(data)) return null
  const rows = (data as CostRow[]).filter(r => r && Number.isFinite(r.cost) && Number(r.cost) > 0 && Number(r.cost) < 5_000_000)
  if (!rows.length) return null
  const r = rows.reduce((a, b) => (Number(b.cost) < Number(a.cost) ? b : a))
  return { idr: Math.round(Number(r.cost)), courier: String(r.name || r.code || "").slice(0, 30), service: String(r.service || "").slice(0, 20), etd: cleanEtd(r.etd) }
}

/** "2-3 day" / "2 - 3 HARI" -> "2-3 hari". */
export function cleanEtd(raw: unknown): string {
  const t = String(raw ?? "").toLowerCase().replace(/\s+/g, " ").trim()
  const m = t.match(/(\d+)\s*(?:-|–|sampai)?\s*(\d+)?/)
  if (!m) return ""
  return m[2] && m[2] !== m[1] ? `${m[1]}-${m[2]} hari` : `${m[1]} hari`
}
