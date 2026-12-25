import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { canManageVenue, getSessionUser } from "@/lib/require-platform-admin"
import { getBookableVenueIds, OWNER_PRICE_RULE } from "@/lib/booking/eligibility"
import { buildVenueChecklist } from "@/lib/partner/checklist"

export const runtime = "nodejs"

/** Jenis lapangan yang didukung tabel `courts`, dengan nama yang dibaca pengelola. */
export const COURT_TYPES: Record<string, string> = {
  futsal: "Futsal", basketball: "Basket", badminton: "Badminton", tennis: "Tenis",
  volleyball: "Voli", pingpong: "Tenis meja", squash: "Skuas", pickleball: "Pickleball",
}

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin")
  if (!origin) return false
  try {
    const o = new URL(origin)
    return o.host === req.headers.get("host") || o.origin === (process.env.NEXT_PUBLIC_SITE_URL || "")
  } catch { return false }
}

const price = (v: unknown) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 20000 && n <= 5000000 && n % 5000 === 0 ? n : null
}
const hour = (v: unknown) => (typeof v === "string" && /^(0[6-9]|1\d|2[0-3]):00$/.test(v) ? v : null)

async function guard(venueId: unknown) {
  const user = await getSessionUser()
  if (!user) return { res: NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 }) }
  if (typeof venueId !== "string" || !(await canManageVenue(user.id, venueId))) {
    return { res: NextResponse.json({ error: "Kamu tidak punya akses ke venue ini" }, { status: 403 }) }
  }
  return { user }
}

async function snapshot(venueId: string) {
  const db = createAdminClient()
  const { data: venue } = await db.from("venues").select("id, slug, operating_hours").eq("id", venueId).maybeSingle()
  if (!venue) return null
  const { data: courts } = await db.from("courts").select("id, name, court_type, is_active").eq("venue_id", venueId).order("created_at")
  const ids = (courts || []).map((c) => c.id)
  const { data: rules } = ids.length
    ? await db.from("pricing_rules").select("court_id, day_type, base_price, name, is_active").in("court_id", ids).eq("is_active", true)
    : { data: [] as { court_id: string; day_type: string; base_price: number; name: string }[] }
  const { count: bookingCount } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("venue_id", venueId)
  const { data: payout } = await db.from("partner_payout_accounts").select("id").eq("kind", "venue").eq("ref_id", venueId).maybeSingle()
  const bookable = (await getBookableVenueIds(db)).has(venueId)
  const hours = venue.operating_hours as { open?: string; close?: string } | null
  const hasHours = !!(hours && typeof hours.open === "string" && typeof hours.close === "string")
  const active = (courts || []).filter((c) => c.is_active)
  const hasRealPrice = (rules || []).some((r) => r.name === OWNER_PRICE_RULE)
  return {
    hours: hasHours ? { open: hours!.open!, close: hours!.close! } : null,
    courts: (courts || []).map((c) => {
      const mine = (rules || []).filter((r) => r.court_id === c.id)
      const pick = (d: string) => Number(mine.find((r) => r.day_type === d)?.base_price ?? 0) || null
      return { id: c.id, name: c.name, type: c.court_type, typeLabel: COURT_TYPES[c.court_type] || c.court_type, active: c.is_active, weekday: pick("weekday"), weekend: pick("weekend") }
    }),
    progress: buildVenueChecklist({ slug: venue.slug, hasHours, courtCount: active.length, hasRealPrice, bookable, hasPayout: !!payout, bookingCount: bookingCount || 0 }),
  }
}

export async function GET(req: Request) {
  const venueId = new URL(req.url).searchParams.get("venueId")
  const g = await guard(venueId)
  if ("res" in g) return g.res
  const data = await snapshot(venueId as string)
  if (!data) return NextResponse.json({ error: "Venue tidak ditemukan" }, { status: 404 })
  return NextResponse.json(data)
}

async function writePrices(courtId: string, weekday: number, weekend: number) {
  const db = createAdminClient()
  await db.from("pricing_rules").delete().eq("court_id", courtId).eq("name", OWNER_PRICE_RULE)
  const { error } = await db.from("pricing_rules").insert([
    { court_id: courtId, name: OWNER_PRICE_RULE, day_type: "weekday", base_price: weekday, priority: 10 },
    { court_id: courtId, name: OWNER_PRICE_RULE, day_type: "weekend", base_price: weekend, priority: 10 },
  ])
  return !error
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan" }, { status: 403 })
  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!b) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 })
  const g = await guard(b.venueId)
  if ("res" in g) return g.res
  const venueId = b.venueId as string
  const db = createAdminClient()

  if (b.action === "set_hours") {
    const open = hour(b.open), close = hour(b.close)
    if (!open || !close || open >= close) return NextResponse.json({ error: "Pilih jam buka yang lebih awal dari jam tutup" }, { status: 400 })
    const { error } = await db.from("venues").update({ operating_hours: { open, close } }).eq("id", venueId)
    if (error) return NextResponse.json({ error: "Gagal menyimpan jam buka" }, { status: 500 })
  } else if (b.action === "add_court") {
    const name = String(b.name || "").trim().slice(0, 60)
    const type = String(b.type || "")
    const weekday = price(b.weekday), weekend = price(b.weekend)
    if (name.length < 2) return NextResponse.json({ error: "Beri nama lapangan, misalnya Lapangan 1" }, { status: 400 })
    if (!COURT_TYPES[type]) return NextResponse.json({ error: "Pilih jenis lapangan dari daftar" }, { status: 400 })
    if (!weekday || !weekend) return NextResponse.json({ error: "Pilih harga hari biasa dan akhir pekan dari daftar" }, { status: 400 })
    const { count } = await db.from("courts").select("id", { count: "exact", head: true }).eq("venue_id", venueId)
    if ((count || 0) >= 50) return NextResponse.json({ error: "Maksimal 50 lapangan per venue" }, { status: 400 })
    const { data: court, error } = await db.from("courts").insert({ venue_id: venueId, name, court_type: type }).select("id").single()
    if (error || !court) return NextResponse.json({ error: "Gagal menambah lapangan" }, { status: 500 })
    const slot = await db.from("court_slots").insert({ court_id: court.id, split_index: 0 })
    if (slot.error || !(await writePrices(court.id, weekday, weekend))) {
      await db.from("courts").delete().eq("id", court.id)
      return NextResponse.json({ error: "Gagal menyiapkan lapangan, coba lagi" }, { status: 500 })
    }
  } else if (b.action === "set_price" || b.action === "toggle_court") {
    const courtId = String(b.courtId || "")
    const { data: court } = await db.from("courts").select("id, venue_id").eq("id", courtId).maybeSingle()
    if (!court || court.venue_id !== venueId) return NextResponse.json({ error: "Lapangan tidak ditemukan" }, { status: 404 })
    if (b.action === "set_price") {
      const weekday = price(b.weekday), weekend = price(b.weekend)
      if (!weekday || !weekend) return NextResponse.json({ error: "Pilih harga dari daftar" }, { status: 400 })
      if (!(await writePrices(courtId, weekday, weekend))) return NextResponse.json({ error: "Gagal menyimpan harga" }, { status: 500 })
    } else {
      const { error } = await db.from("courts").update({ is_active: b.active === true }).eq("id", courtId)
      if (error) return NextResponse.json({ error: "Gagal mengubah status lapangan" }, { status: 500 })
    }
  } else {
    return NextResponse.json({ error: "Aksi tidak dikenal" }, { status: 400 })
  }
  return NextResponse.json({ ok: true, ...(await snapshot(venueId)) })
}
