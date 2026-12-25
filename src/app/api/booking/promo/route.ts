import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"
import { NOT_VERIFIED_BODY } from "@/lib/auth/verification"

/**
 * POST /api/booking/promo { venueId, code, hours }
 * Looks up ONE code the caller already knows (login required). The promos table itself is not
 * readable by customers. The final price is still recomputed in /api/booking/create.
 */
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ valid: false, error: "Silakan login dulu" }, { status: 401 })

  if (!user.verified) return NextResponse.json({ valid: false, ...NOT_VERIFIED_BODY }, { status: 403 })

  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ valid: false, error: "Invalid JSON" }, { status: 400 }) }
  const venueId = String(body.venueId || "")
  const code = String(body.code || "").trim().toUpperCase()
  const hours = Number(body.hours)
  if (!venueId || !code || code.length > 40) return NextResponse.json({ valid: false, error: "Kode promo tidak valid" }, { status: 400 })

  const admin = createAdminClient()
  const nowIso = new Date().toISOString()
  const { data: promo } = await admin.from("promos")
    .select("id, venue_id, code, discount_type, discount_value, min_booking_hours, max_usage, current_usage, valid_from, valid_until, is_active")
    .eq("venue_id", venueId).eq("code", code).eq("is_active", true)
    .lte("valid_from", nowIso).gte("valid_until", nowIso).maybeSingle()

  const notFound = { valid: false, error: "Kode promo tidak ditemukan atau sudah kadaluarsa" }
  if (!promo) return NextResponse.json(notFound)
  if (promo.max_usage && (promo.current_usage || 0) >= promo.max_usage) return NextResponse.json({ valid: false, error: "Kuota promo sudah habis" })
  if (promo.min_booking_hours && hours < Number(promo.min_booking_hours)) {
    return NextResponse.json({ valid: false, error: `Minimal booking ${promo.min_booking_hours} jam untuk promo ini` })
  }
  return NextResponse.json({ valid: true, promo })
}
