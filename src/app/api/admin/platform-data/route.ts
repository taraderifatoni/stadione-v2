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
    const [pay, bookings, members, venues] = await Promise.all([
      admin.from("payment_records").select("amount").eq("status", "paid").limit(50000),
      admin.from("bookings").select("id", { count: "exact", head: true }),
      admin.from("members").select("id", { count: "exact", head: true }),
      admin.from("venues").select("name").order("created_at", { ascending: false }).limit(10),
    ])
    const err = pay.error || bookings.error || members.error || venues.error
    if (err) return NextResponse.json({ error: err.message }, { status: 500 })
    return NextResponse.json({
      revenue: (pay.data || []).reduce((s, p: { amount: number | string | null }) => s + Number(p.amount || 0), 0),
      bookings: bookings.count || 0,
      members: members.count || 0,
      topVenues: venues.data || [],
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
