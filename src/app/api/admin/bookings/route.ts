import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"
import { withCourtName } from "@/lib/admin/booking-courts"

// Tanggal "hari ini" mengikuti zona waktu Indonesia (WIB), bukan UTC server.
function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}

/** Booking mulai hari ini (WIB) untuk halaman Booking admin. Dibaca lewat service role setelah cek platform admin. */
export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response

  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("id, user_id, booking_date, start_time, end_time, final_price, status, court_slots(courts(name)), venues(name, slug)")
    .gte("booking_date", todayWib())
    .order("booking_date", { ascending: true })
    .order("start_time", { ascending: true })
    .limit(300)

  if (error) return NextResponse.json({ error: "Gagal memuat booking." }, { status: 500 })
  return NextResponse.json({ bookings: (data || []).map((row) => withCourtName(row as { court_slots?: unknown })) })
}
