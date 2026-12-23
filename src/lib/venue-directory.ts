import { getBookableVenueIds } from "@/lib/booking/eligibility"
import { createAdminClient } from "@/lib/supabase/admin"
import { findFreeSlotIds, validateRequest } from "@/lib/booking/server-booking"
import { classifyVenue, matchesVenueQuery, type SportKey } from "@/lib/sport-art"

export type VenueCardData = {
  id: string
  name: string
  slug: string
  city: string | null
  activeDomains: string[]
  sport: SportKey
  courtCount: number
  minPrice?: number
  /** Punya pemilik terdaftar dan harga terkonfirmasi, jadi boleh di-booking. */
  bookable: boolean
}

export type VenueDirectory = {
  venues: VenueCardData[]
  totalVenues: number
  /** Venue yang benar-benar boleh di-booking sekarang. */
  bookableVenues: number
  totalCourts: number
  topCities: string[]
  cities: string[]
  sportCounts: Record<string, number>
  membershipCount: number
  academyCount: number
}

type VenueRow = {
  id: string
  name: string
  slug: string
  city: string | null
  active_domains: unknown
}

type CourtRow = { id: string; venue_id: string }
type PricingRow = { court_id: string; base_price: number | string | null }

export function parseDomains(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string")
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * Read-only directory of active venues with court counts and entry prices.
 * Price = cheapest active pricing rule across the venue's courts, if any.
 */
export async function getVenueDirectory(): Promise<VenueDirectory> {
  const supabase = createAdminClient()
  const [venuesRes, courtsRes, pricingRes] = await Promise.all([
    supabase
      .from("venues")
      .select("id, name, slug, city, active_domains, created_at")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("courts").select("id, venue_id").eq("is_active", true).limit(500),
    supabase.from("pricing_rules").select("court_id, base_price").eq("is_active", true).limit(1000),
  ])

  const bookableIds = await getBookableVenueIds(supabase)
  const venueRows = (venuesRes.data || []) as VenueRow[]
  const courts = (courtsRes.data || []) as CourtRow[]
  const pricing = (pricingRes.data || []) as PricingRow[]

  const courtIdsByVenue = new Map<string, string[]>()
  for (const court of courts) {
    const list = courtIdsByVenue.get(court.venue_id) || []
    list.push(court.id)
    courtIdsByVenue.set(court.venue_id, list)
  }

  const minPriceByCourt = new Map<string, number>()
  for (const rule of pricing) {
    const price = Number(rule.base_price)
    if (!Number.isFinite(price) || price <= 0) continue
    const current = minPriceByCourt.get(rule.court_id)
    if (current === undefined || price < current) minPriceByCourt.set(rule.court_id, price)
  }

  const venues: VenueCardData[] = venueRows
    .map((venue) => {
      const courtIds = courtIdsByVenue.get(venue.id) || []
      let minPrice: number | undefined
      for (const id of courtIds) {
        const price = minPriceByCourt.get(id)
        if (price !== undefined && (minPrice === undefined || price < minPrice)) minPrice = price
      }
      return {
        id: venue.id,
        name: venue.name,
        slug: venue.slug,
        city: venue.city,
        activeDomains: parseDomains(venue.active_domains),
        sport: classifyVenue(venue),
        courtCount: courtIds.length,
        // harga isian venue yang belum dikonfirmasi tidak ditampilkan
        minPrice: bookableIds.has(venue.id) ? minPrice : undefined,
        bookable: bookableIds.has(venue.id),
      }
    })
    .sort((a, b) => b.courtCount - a.courtCount)

  const cityCounts = new Map<string, number>()
  for (const venue of venues) {
    const city = (venue.city || "").trim()
    if (!city) continue
    cityCounts.set(city, (cityCounts.get(city) || 0) + 1)
  }

  const sportCounts: Record<string, number> = {}
  for (const venue of venues) {
    sportCounts[venue.sport] = (sportCounts[venue.sport] || 0) + 1
  }

  return {
    venues,
    totalVenues: venues.length,
    bookableVenues: venues.filter((v) => v.bookable).length,
    totalCourts: courts.length,
    cities: [...cityCounts.keys()].sort((a, b) => a.localeCompare(b, "id")),
    topCities: [...cityCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([city]) => city),
    sportCounts,
    membershipCount: venues.filter((v) => v.activeDomains.includes("membership")).length,
    academyCount: venues.filter((v) => v.activeDomains.includes("academy")).length,
  }
}

export function matchesDirectoryQuery(venue: VenueCardData, rawQuery: string): boolean {
  return matchesVenueQuery(
    { name: venue.name, city: venue.city, slug: venue.slug, active_domains: venue.activeDomains },
    rawQuery
  )
}

export type VenueFilters = { q: string; city: string; sport: string; service: string; max: number; sort: string; date: string; time: string }

export function parseVenueFilters(params: Record<string, string | string[] | undefined>): VenueFilters {
  const one = (key: string) => {
    const raw = params[key]
    return (Array.isArray(raw) ? raw[0] : raw || "").trim()
  }
  const max = Number(one("max"))
  return { q: one("q"), city: one("city"), sport: one("sport"), service: one("service"), max: Number.isFinite(max) && max > 0 ? max : 0, sort: one("sort"), date: one("date"), time: one("time") }
}

export function applyVenueFilters(venues: VenueCardData[], f: VenueFilters): VenueCardData[] {
  let out = venues
  if (f.q) out = out.filter((v) => matchesDirectoryQuery(v, f.q))
  if (f.city) out = out.filter((v) => (v.city || "").trim().toLowerCase() === f.city.toLowerCase())
  if (f.sport) out = out.filter((v) => v.sport === f.sport)
  if (f.service) out = out.filter((v) => v.activeDomains.includes(f.service))
  if (f.max) out = out.filter((v) => v.minPrice !== undefined && v.minPrice <= f.max)
  if (f.sort === "murah") out = [...out].sort((a, b) => (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity))
  else if (f.sort === "lapangan") out = [...out].sort((a, b) => b.courtCount - a.courtCount)
  return out
}

/**
 * Venue yang punya minimal satu lapangan kosong pada tanggal dan jam mulai tertentu (durasi 1 jam).
 * Memakai aturan yang sama dengan API booking (findFreeSlotIds, validateRequest).
 * Mengembalikan error jika tanggal/jam tidak valid atau sudah lewat.
 */
export async function getAvailableVenueIds(date: string, time: string): Promise<{ ids: Set<string>; error?: string }> {
  const startTime = /^\d{2}:00$/.test(time) ? `${time}:00` : time
  const invalid = validateRequest(date, startTime, 1)
  if (invalid) return { ids: new Set(), error: invalid }

  const admin = createAdminClient()
  const { data } = await admin.from("courts").select("id, venue_id").eq("is_active", true).limit(500)
  const courts = (data || []) as { id: string; venue_id: string }[]
  const ids = new Set<string>()
  for (let i = 0; i < courts.length; i += 20) {
    const batch = courts.slice(i, i + 20)
    const results = await Promise.all(batch.map((c) => findFreeSlotIds(admin, c.id, date, startTime, 1).catch(() => [] as string[])))
    results.forEach((free, idx) => { if (free.length > 0) ids.add(batch[idx].venue_id) })
  }
  return { ids }
}

/** Tanggal hari ini (WIB) dan batas 60 hari ke depan, format YYYY-MM-DD, untuk input tanggal. */
export function wibDateRange(): { today: string; maxDate: string } {
  const wib = Date.now() + 7 * 3600_000
  return { today: new Date(wib).toISOString().slice(0, 10), maxDate: new Date(wib + 60 * 86400_000).toISOString().slice(0, 10) }
}
