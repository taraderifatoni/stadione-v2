import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Siapa yang boleh menerima booking online.
 *
 * Sebuah venue baru bisa di-booking bila:
 *  1. punya pemilik atau manajer terdaftar (`venue_roles`), dan
 *  2. harganya sudah dikonfirmasi, artinya BUKAN harga isian bawaan impor
 *     (hari biasa Rp100.000 dan akhir pekan Rp150.000, seperti di migrasi seed_venues).
 *
 * Pengecualian sementara: slug di `BOOKING_ALLOW_SLUGS` (dipisah koma) selalu boleh,
 * dipakai untuk tes bayar. Default "iron-gym-jakarta". Untuk mencabutnya, set env
 * `BOOKING_ALLOW_SLUGS=` (kosong) lalu deploy ulang.
 */
const PLACEHOLDER_PRICES = new Set([100000, 150000])

/** Nama aturan harga yang ditulis pengelola lewat dashboard. Harga ini selalu dianggap harga sungguhan, berapa pun nilainya. */
export const OWNER_PRICE_RULE = "Harga pemilik"

/** Harga dianggap sungguhan bila ditulis pengelola lewat dashboard, atau bukan angka isian bawaan impor. */
export function isRealPrice(ruleName: string | null | undefined, basePrice: number | string): boolean {
  return ruleName === OWNER_PRICE_RULE || !PLACEHOLDER_PRICES.has(Number(basePrice))
}

export function allowedSlugs(): Set<string> {
  const raw = process.env.BOOKING_ALLOW_SLUGS ?? "iron-gym-jakarta"
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))
}

type VenueRow = { id: string; slug: string }

/** Id semua venue aktif yang boleh menerima booking. */
export async function getBookableVenueIds(admin: SupabaseClient): Promise<Set<string>> {
  const [venues, roles, courts, rules] = await Promise.all([
    admin.from("venues").select("id, slug").eq("status", "active").limit(500),
    admin.from("venue_roles").select("venue_id").in("role", ["owner", "manager"]).limit(5000),
    admin.from("courts").select("id, venue_id").eq("is_active", true).limit(2000),
    admin.from("pricing_rules").select("court_id, base_price, name").eq("is_active", true).limit(5000),
  ])
  const allow = allowedSlugs()
  const owned = new Set((roles.data || []).map((r: { venue_id: string }) => r.venue_id))
  const venueOfCourt = new Map((courts.data || []).map((c: { id: string; venue_id: string }) => [c.id, c.venue_id]))
  const hasRealPrice = new Set<string>()
  for (const r of (rules.data || []) as { court_id: string; base_price: number | string; name?: string }[]) {
    const venueId = venueOfCourt.get(r.court_id)
    if (venueId && isRealPrice(r.name, r.base_price)) hasRealPrice.add(venueId)
  }
  const ok = new Set<string>()
  for (const v of (venues.data || []) as VenueRow[]) {
    if (allow.has(v.slug) || (owned.has(v.id) && hasRealPrice.has(v.id))) ok.add(v.id)
  }
  return ok
}

export async function isVenueBookable(admin: SupabaseClient, venueId: string): Promise<boolean> {
  return (await getBookableVenueIds(admin)).has(venueId)
}

export const NOT_BOOKABLE_MESSAGE = "Venue ini belum menerima booking online."
