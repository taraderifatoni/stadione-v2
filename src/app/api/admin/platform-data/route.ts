import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

/** Data ringkasan untuk halaman admin platform. Hanya platform_admin. */
export async function GET(request: NextRequest) {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const kind = request.nextUrl.searchParams.get("kind")
  const admin = createAdminClient()

  if (kind === "venues") {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const [venuesRes, courtsRes, todayRes] = await Promise.all([
      admin.from("venues").select("*").order("created_at", { ascending: false }).limit(200),
      admin.from("courts").select("venue_id").limit(5000),
      admin.from("bookings").select("venue_id").eq("booking_date", today).limit(5000),
    ])
    if (venuesRes.error) return NextResponse.json({ error: venuesRes.error.message }, { status: 500 })
    const courtCount: Record<string, number> = {}
    for (const c of (courtsRes.data || []) as Array<{ venue_id: string }>) courtCount[c.venue_id] = (courtCount[c.venue_id] || 0) + 1
    const todayCount: Record<string, number> = {}
    for (const b of (todayRes.data || []) as Array<{ venue_id: string }>) todayCount[b.venue_id] = (todayCount[b.venue_id] || 0) + 1
    return NextResponse.json((venuesRes.data || []).map((v) => ({ ...v, courts_count: courtCount[v.id] || 0, bookings_today: todayCount[v.id] || 0 })))
  }

  if (kind === "reports") {
    const PAID_BOOKING = ["paid", "confirmed", "completed"]
    const [pay, bookings, members, bookingRows, merchRows] = await Promise.all([
      admin.from("payment_records").select("amount").eq("status", "paid").limit(50000),
      admin.from("bookings").select("id", { count: "exact", head: true }),
      admin.from("members").select("id", { count: "exact", head: true }),
      admin.from("bookings").select("booking_date, final_price, venue_id, venues(name)").in("status", PAID_BOOKING).limit(50000),
      admin.from("merch_orders").select("paid_at, created_at, total_idr, refunded_idr").in("state", ["paid", "refunded"]).limit(50000),
    ])
    const err = pay.error || bookings.error || members.error || bookingRows.error || merchRows.error
    if (err) return NextResponse.json({ error: err.message }, { status: 500 })

    type Month = { month: string; bookingCount: number; bookingIdr: number; merchCount: number; merchIdr: number }
    const monthMap = new Map<string, Month>()
    const venueMap = new Map<string, { venue: string; bookingCount: number; bookingIdr: number }>()
    const emptyMonth = (month: string): Month => ({ month, bookingCount: 0, bookingIdr: 0, merchCount: 0, merchIdr: 0 })
    const wibDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" })

    for (const row of (bookingRows.data || []) as Array<{ booking_date: string; final_price: number | string | null; venue_id: string | null; venues: { name?: string | null } | Array<{ name?: string | null }> | null }>) {
      const month = String(row.booking_date || "").slice(0, 7)
      if (!month) continue
      const amount = Number(row.final_price || 0)
      const cur = monthMap.get(month) || emptyMonth(month)
      cur.bookingCount += 1
      cur.bookingIdr += amount
      monthMap.set(month, cur)
      const venue = Array.isArray(row.venues) ? row.venues[0] : row.venues
      const name = venue?.name || "Venue tanpa nama"
      const key = row.venue_id || name
      const agg = venueMap.get(key) || { venue: name, bookingCount: 0, bookingIdr: 0 }
      agg.bookingCount += 1
      agg.bookingIdr += amount
      venueMap.set(key, agg)
    }

    let merchIdr = 0
    for (const row of (merchRows.data || []) as Array<{ paid_at: string | null; created_at: string; total_idr: number | string | null; refunded_idr: number | string | null }>) {
      const month = wibDay.format(new Date(row.paid_at || row.created_at)).slice(0, 7)
      const net = Number(row.total_idr || 0) - Number(row.refunded_idr || 0)
      merchIdr += net
      const cur = monthMap.get(month) || emptyMonth(month)
      cur.merchCount += 1
      cur.merchIdr += net
      monthMap.set(month, cur)
    }

    return NextResponse.json({
      revenue: (pay.data || []).reduce((s, p: { amount: number | string | null }) => s + Number(p.amount || 0), 0),
      bookings: bookings.count || 0,
      members: members.count || 0,
      merchIdr,
      monthly: [...monthMap.values()].sort((x, y) => y.month.localeCompare(x.month)),
      venues: [...venueMap.values()].sort((x, y) => y.bookingIdr - x.bookingIdr),
    })
  }

  if (kind === "roles") {
    const { data, error } = await admin.from("venue_roles").select("user_id, role, venues(name)").limit(500)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const ids = [...new Set((data || []).map((r) => r.user_id))]
    const names: Record<string, string> = {}
    await Promise.all(ids.map(async (id) => {
      const { data: u } = await admin.auth.admin.getUserById(id)
      const meta = (u?.user?.user_metadata || {}) as Record<string, unknown>
      names[id] = String(meta.full_name || meta.name || u?.user?.email || "")
    }))
    return NextResponse.json((data || []).map((r) => ({ ...r, display_name: names[r.user_id] || "" })))
  }

  return NextResponse.json({ error: "kind tidak dikenal" }, { status: 400 })
}
