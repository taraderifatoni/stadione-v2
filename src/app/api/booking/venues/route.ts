import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getBookableVenueIds } from "@/lib/booking/eligibility"

export const dynamic = "force-dynamic"

/** GET /api/booking/venues → venue yang boleh di-booking (punya pemilik terdaftar dan harga terkonfirmasi). */
export async function GET() {
  const admin = createAdminClient()
  const ids = await getBookableVenueIds(admin)
  if (ids.size === 0) return NextResponse.json({ venues: [] })
  const { data } = await admin.from("venues").select("id, name, slug, city").in("id", [...ids]).order("name")
  return NextResponse.json({ venues: data || [] })
}
