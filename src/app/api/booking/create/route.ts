import { requireVerified } from "@/lib/auth/require-verified"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createDokuPayment, getAppPublicUrl } from "@/lib/doku/client"
import { addHours, computeBookingPrice } from "@/lib/booking/server-pricing"
import { isVenueBookable, NOT_BOOKABLE_MESSAGE } from "@/lib/booking/eligibility"
import { findFreeSlotIds, getRequestUser, releaseStalePending, validateRequest } from "@/lib/booking/server-booking"

/**
 * POST /api/booking/create
 * body: { courtId, date, startTime, hours, promoCode? }
 * Price, availability and slot are decided on the server. The client's amount is never used.
 * Creates: bookings(pending) + payment_records(pending) + DOKU checkout, returns payment_url.
 */
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Silakan login dulu" }, { status: 401 })

  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const { courtId, date, promoCode } = body
  if (promoCode) {
    const blocked = requireVerified(user.verified)
    if (blocked) return blocked
  }
  const hours = Number(body.hours)
  const startTime = String(body.startTime || "")
  const startFull = startTime.length === 5 ? `${startTime}:00` : startTime

  const invalid = validateRequest(date || "", startFull, hours)
  if (invalid || !courtId) return NextResponse.json({ error: invalid || "courtId wajib" }, { status: 400 })

  const admin = createAdminClient()
  const { data: court } = await admin.from("courts").select("id, name, venue_id").eq("id", courtId).eq("is_active", true).maybeSingle()
  if (!court) return NextResponse.json({ error: "Lapangan tidak ditemukan" }, { status: 404 })

  if (!(await isVenueBookable(admin, court.venue_id))) return NextResponse.json({ error: NOT_BOOKABLE_MESSAGE }, { status: 403 })

  const priced = await computeBookingPrice(admin, {
    courtId, venueId: court.venue_id, date, startTime: startFull, hours, userId: user.id, promoCode,
  })
  if (!priced.ok) return NextResponse.json({ error: priced.error }, { status: 400 })
  const { price } = priced
  if (price.finalPrice < 10000) return NextResponse.json({ error: "Total pembayaran minimal Rp 10.000" }, { status: 400 })

  await releaseStalePending(admin, courtId, date)
  const free = await findFreeSlotIds(admin, courtId, date, startFull, hours)
  if (!free.length) return NextResponse.json({ error: "Slot sudah dipesan, pilih jam lain" }, { status: 409 })

  const endTime = addHours(startFull, hours)
  const { data: booking, error: be } = await admin.from("bookings").insert({
    venue_id: court.venue_id, court_slot_id: free[0], user_id: user.id,
    booking_date: date, start_time: startFull, end_time: endTime, total_hours: hours,
    base_price: price.ratePerHour, discount_amount: price.promoDiscount + price.memberDiscount,
    promo_id: price.promoId, final_price: price.finalPrice, status: "pending",
  }).select("id").single()

  if (be || !booking) {
    // 23P01 = exclusion_violation: someone grabbed the slot between check and insert
    const conflict = (be as any)?.code === "23P01"
    return NextResponse.json({ error: conflict ? "Slot sudah dipesan, pilih jam lain" : "Gagal membuat booking" }, { status: conflict ? 409 : 500 })
  }

  const invoiceNumber = `STD-${booking.id.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
  const { error: pe } = await admin.from("payment_records").insert({
    user_id: user.id, venue_id: court.venue_id, reference_type: "booking", reference_id: booking.id,
    amount: price.finalPrice, status: "pending", doku_invoice_id: invoiceNumber,
  })
  if (pe) {
    await admin.from("bookings").update({ status: "cancelled" }).eq("id", booking.id)
    return NextResponse.json({ error: "Gagal membuat catatan pembayaran" }, { status: 500 })
  }

  try {
    const doku = await createDokuPayment({
      amount: price.finalPrice,
      invoiceNumber,
      itemName: `${court.name} ${date} ${startFull.slice(0, 5)}-${endTime.slice(0, 5)}`,
      customerName: user.name,
      customerEmail: user.email,
      callbackUrl: `${getAppPublicUrl()}/my-bookings`,
    })
    if (!doku.payment_url) throw new Error("DOKU tidak mengembalikan payment_url")
    return NextResponse.json({
      success: true, bookingId: booking.id, invoice: invoiceNumber, amount: price.finalPrice,
      payment_url: doku.payment_url, expires_at: doku.expired_date || null,
    })
  } catch (e: any) {
    console.error("[booking/create] DOKU error", e?.message)
    await admin.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", booking.id)
    await admin.from("payment_records").update({ status: "failed" }).eq("doku_invoice_id", invoiceNumber)
    return NextResponse.json({ error: "Gagal membuat pembayaran, coba lagi" }, { status: 502 })
  }
}
