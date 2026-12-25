import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

/** Pemesan lapangan dan member untuk halaman Pelanggan admin. Service role setelah cek platform admin. */
export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const supabase = createAdminClient()
  const [b, m] = await Promise.all([
    supabase.from("bookings").select("user_id, booking_date, final_price, status").not("user_id", "is", null).order("booking_date", { ascending: false }).limit(1000),
    supabase.from("members").select("id, user_id, status, end_date, membership_plans(name), venues(name)").order("created_at", { ascending: false }).limit(300),
  ])
  if (b.error || m.error) return NextResponse.json({ error: "Gagal memuat pelanggan." }, { status: 500 })
  return NextResponse.json({ bookings: b.data || [], members: m.data || [] })
}
