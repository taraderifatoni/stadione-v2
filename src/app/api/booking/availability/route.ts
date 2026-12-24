import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { computeBookingPrice } from "@/lib/booking/server-pricing"
import { isVenueBookable, NOT_BOOKABLE_MESSAGE } from "@/lib/booking/eligibility"
import {
  BOOKING_CLOSE_HOUR, BOOKING_OPEN_HOUR, findFreeSlotIds, getRequestUser, releaseStalePending, validateRequest,
} from "@/lib/booking/server-booking"

/** GET /api/booking/availability?courtId=&date=YYYY-MM-DD&hours=1 → start times with availability and server price */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams
  const courtId = q.get("courtId") || ""
  const date = q.get("date") || ""
  const hours = Number(q.get("hours") || 1)
  if (!courtId) return NextResponse.json({ error: "courtId wajib" }, { status: 400 })

  const admin = createAdminClient()
  const { data: court } = await admin.from("courts").select("id, venue_id").eq("id", courtId).eq("is_active", true).maybeSingle()
  if (!court) return NextResponse.json({ error: "Lapangan tidak ditemukan" }, { status: 404 })

  if (!(await isVenueBookable(admin, court.venue_id))) return NextResponse.json({ error: NOT_BOOKABLE_MESSAGE }, { status: 403 })

  const user = await getRequestUser(request)
  await releaseStalePending(admin, courtId, date)

  const slots = []
  for (let h = BOOKING_OPEN_HOUR; h + hours <= BOOKING_CLOSE_HOUR; h++) {
    const startTime = `${String(h).padStart(2, "0")}:00:00`
    if (validateRequest(date, startTime, hours)) { // past / invalid → listed as unavailable
      slots.push({ start_time: startTime, available: false, price: null })
      continue
    }
    const free = await findFreeSlotIds(admin, courtId, date, startTime, hours)
    const priced = await computeBookingPrice(admin, {
      courtId, venueId: court.venue_id, date, startTime, hours, userId: user?.id || "00000000-0000-0000-0000-000000000000",
    })
    slots.push({ start_time: startTime, available: free.length > 0 && priced.ok, price: priced.ok ? priced.price.finalPrice : null })
  }
  return NextResponse.json({ slots })
}
