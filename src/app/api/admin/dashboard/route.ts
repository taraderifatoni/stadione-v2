import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

// Tanggal "hari ini" mengikuti zona waktu Indonesia (WIB), bukan UTC server.
function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}

const PAID_STATUSES = ["paid", "confirmed", "completed"]

export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const supabase = createAdminClient()
  const today = todayWib()

  const [v, b, m, s, ve, todayBookings, pendingBookings, pendingVenueApps] = await Promise.all([
    supabase.from("venues").select("id", { count: "exact", head: true }),
    supabase.from("bookings").select("id", { count: "exact", head: true }),
    supabase.from("members").select("id", { count: "exact", head: true }),
    supabase.from("students").select("id", { count: "exact", head: true }),
    supabase.from("venues").select("id, name, slug").eq("status", "active").limit(10),
    supabase.from("bookings").select("id, status, final_price, start_time, end_time, courts(name), venues(name)").eq("booking_date", today).order("start_time", { ascending: true }).limit(200),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("venue_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ])

  const todayRows = (todayBookings.data || []) as Array<{ status?: string | null; final_price?: number | string | null }>
  const todayRevenue = todayRows
    .filter((r) => PAID_STATUSES.includes(String(r.status || "")))
    .reduce((sum, r) => sum + Number(r.final_price || 0), 0)

  return NextResponse.json({
    venues: v.count || 0,
    bookings: b.count || 0,
    members: m.count || 0,
    students: s.count || 0,
    venueList: ve.data || [],
    today: {
      date: today,
      bookings: todayRows.length,
      revenue: todayRevenue,
      schedule: todayBookings.data || [],
    },
    needsAction: {
      pendingBookings: pendingBookings.count || 0,
      pendingVenueApplications: pendingVenueApps.count || 0,
    },
  })
}
