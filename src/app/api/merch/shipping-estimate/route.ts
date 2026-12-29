import { estimateShipping } from "@/lib/merch/shipping-estimate"
import { ITEM_GRAMS } from "@/lib/merch/shipping-estimate-core"
import { allowRate, fail, json } from "@/lib/merch/http"

export const runtime = "nodejs"

/** Estimasi ongkir publik. Hasilnya selalu berlabel estimasi; angka resmi dihitung saat penawaran dibuat. */
export async function GET(req: Request) {
  const u = new URL(req.url)
  const province = u.searchParams.get("province") || ""
  const city = (u.searchParams.get("city") || "").slice(0, 80)
  const item = u.searchParams.get("item") || "atasan"
  const qty = Math.min(Math.max(Math.floor(Number(u.searchParams.get("qty")) || 1), 1), 10000)
  if (!/^\d{2}$/.test(province) || !city) return fail(400, "Pilih provinsi dan kota tujuan")
  if (!(item in ITEM_GRAMS)) return fail(400, "Produk tidak dikenal")
  const ip = (req.headers.get("x-forwarded-for") || "anon").split(",")[0].trim()
  if (!(await allowRate(`shipest:${ip}`, 30, 60))) return fail(429, "Terlalu banyak permintaan")
  const r = await estimateShipping({ provinceCode: province, city, item, qty })
  return json({ ok: true, estimate: r.ok ? r : null, reason: r.ok ? null : r.reason })
}
