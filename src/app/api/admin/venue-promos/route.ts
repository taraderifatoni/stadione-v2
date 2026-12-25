import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

export const runtime = "nodejs"

/** Promo mitra: promos.venue_id menunjukkan venue yang menanggung. Hanya dibaca; tidak mengubah aturan harga. */
export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("promos")
    .select("id, code, venue_id, discount_type, discount_value, min_booking_hours, valid_from, valid_until, max_usage, current_usage, is_active, venues(name)")
    .order("created_at", { ascending: false })
    .limit(300)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: data || [] })
}
