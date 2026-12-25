import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"
import { withCourtName } from "@/lib/admin/booking-courts"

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

  const [v, b, m, s, todayBookings, pendingVenueApps, issues] = await Promise.all([
    supabase.from("venues").select("id", { count: "exact", head: true }),
    supabase.from("bookings").select("id", { count: "exact", head: true }),
    supabase.from("members").select("id", { count: "exact", head: true }),
    supabase.from("students").select("id", { count: "exact", head: true }),
    supabase.from("bookings").select("id, status, final_price, start_time, end_time, court_slots(courts(name)), venues(name)").eq("booking_date", today).order("start_time", { ascending: true }).limit(300),
    supabase.from("venue_applications").select("id, venue_name, city, created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(50),
    // Tabel payment_issues belum ada di produksi pada saat ini. Jika belum ada, daftarnya kosong dan halaman tetap jalan.
    supabase.from("payment_issues").select("id, kind, detail, created_at, reference_type, reference_id, venues(name)").is("resolved_at", null).order("created_at", { ascending: false }).limit(50),
  ])

  const todayRows = ((todayBookings.data || []) as Array<{ status?: string | null; final_price?: number | string | null }>)
  const todayRevenue = todayRows
    .filter((r) => PAID_STATUSES.includes(String(r.status || "")))
    .reduce((sum, r) => sum + Number(r.final_price || 0), 0)

  return NextResponse.json({
    venues: v.count || 0,
    bookings: b.count || 0,
    members: m.count || 0,
    students: s.count || 0,
    today: {
      date: today,
      bookings: todayRows.length,
      revenue: todayRevenue,
      schedule: (todayBookings.data || []).map((row) => withCourtName(row as { court_slots?: unknown })),
    },
    venueApplications: pendingVenueApps.data || [],
    paymentIssues: issues.error ? [] : issues.data || [],
  })
}
