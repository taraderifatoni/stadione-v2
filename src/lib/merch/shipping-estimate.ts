import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { PROVINCES } from "@/lib/indonesia-regions"
import { COURIERS, parcelGrams, pickCheapest, pickDestination, type Estimate } from "./shipping-estimate-core"

const BASE = process.env.RAJAONGKIR_BASE_URL || "https://rajaongkir.komerce.id/api/v1"
const DAILY_LIMIT = 90 // paket gratis 100 per hari; sisakan jarak aman
const TTL_MS = 7 * 86_400_000

export type EstimateResult =
  | { ok: true; idr: number; courier: string; service: string; etd: string; weight_kg: number; source: "api" }
  | { ok: false; reason: "no_key" | "quota" | "unknown_destination" | "failed" }

async function cached<T>(key: string): Promise<T | null> {
  const { data } = await createAdminClient().from("merch_ship_cache").select("value,created_at").eq("key", key).maybeSingle()
  if (!data || Date.now() - new Date(data.created_at).getTime() > TTL_MS) return null
  return data.value as T
}
async function store(key: string, value: unknown) {
  await createAdminClient().from("merch_ship_cache").upsert({ key, value, created_at: new Date().toISOString() })
}

async function hit(): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("merch_ship_hit", { p_limit: DAILY_LIMIT })
  return !error && data === true
}

async function call(key: string, path: string, init?: RequestInit): Promise<any | null> {
  if (!(await hit())) throw new Error("quota")
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), 4000)
  try {
    const r = await fetch(`${BASE}${path}`, { ...init, headers: { key, ...(init?.headers || {}) }, signal: ctl.signal, cache: "no-store" })
    if (!r.ok) return null
    return await r.json()
  } catch { return null } finally { clearTimeout(t) }
}

async function destinationId(key: string, province: string, city: string): Promise<number | null> {
  const ck = `dest:${province}:${city}`
  const hit0 = await cached<{ id: number | null }>(ck)
  if (hit0) return hit0.id
  const term = city.replace(/^(Kabupaten|Kota Administrasi|Kota)\s+/i, "")
  const j = await call(key, `/destination/domestic-destination?search=${encodeURIComponent(term)}&limit=50&offset=0`)
  if (!j) return null
  const id = pickDestination(j.data, province, city)
  await store(ck, { id })
  return id
}

/** Estimasi ongkir untuk ditampilkan sebagai "Estimasi". Hanya dipanggil dari server; kunci tidak pernah ke browser. */
export async function estimateShipping(input: { provinceCode: string; city: string; item: string; qty: number }): Promise<EstimateResult> {
  const key = process.env.RAJAONGKIR_API_KEY
  if (!key) return { ok: false, reason: "no_key" }
  const province = PROVINCES.find(p => p.code === input.provinceCode)?.name
  if (!province) return { ok: false, reason: "unknown_destination" }
  const origin = process.env.SHIPPING_ORIGIN_CITY || "Kota Yogyakarta"
  const originProvince = process.env.SHIPPING_ORIGIN_PROVINCE || "Daerah Istimewa Yogyakarta"
  const grams = parcelGrams(input.item, input.qty)
  const ck = `cost:${originProvince}:${origin}:${province}:${input.city}:${grams}`
  const known = await cached<Estimate | { none: true }>(ck)
  if (known) return "none" in known ? { ok: false, reason: "failed" } : { ok: true, ...known, weight_kg: grams / 1000, source: "api" }
  try {
    const o = await destinationId(key, originProvince, origin)
    const d = await destinationId(key, province, input.city)
    if (!o || !d) return { ok: false, reason: "unknown_destination" }
    const body = new URLSearchParams({ origin: String(o), destination: String(d), weight: String(grams), courier: COURIERS.join(":") })
    const j = await call(key, "/calculate/domestic-cost", { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" } })
    const best = j ? pickCheapest(j.data) : null
    if (!best) return { ok: false, reason: "failed" }
    await store(ck, best)
    return { ok: true, ...best, weight_kg: grams / 1000, source: "api" }
  } catch (e: any) {
    return { ok: false, reason: e?.message === "quota" ? "quota" : "failed" }
  }
}
