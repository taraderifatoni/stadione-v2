import { NextRequest, NextResponse } from "next/server"
import { createDokuPayment, getAppPublicUrl } from "@/lib/doku/client"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"

/**
 * POST /api/payment/create — payment for an existing booking (POS) or membership.
 * Auth required. The amount is ALWAYS read from the database, never from the request body.
 * (Online booking uses /api/booking/create which does everything in one step.)
 */
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const { bookingId, referenceType, referenceId, itemName } = body
  const admin = createAdminClient()

  async function isVenueStaff(venueId: string) {
    const { data } = await admin.from("venue_roles").select("role").eq("venue_id", venueId).eq("user_id", user!.id)
      .in("role", ["owner", "manager", "staff"]).limit(1)
    return !!data?.length
  }

  try {
    let ownerId = "", venueId = "", amount = 0, refType = "booking", refId = ""

    if (referenceType === "membership") {
      const { data: member } = await admin.from("members").select("id, user_id, venue_id, plan_id").eq("id", referenceId).maybeSingle()
      if (!member) return NextResponse.json({ error: "Membership tidak ditemukan" }, { status: 404 })
      if (member.user_id !== user.id && !(await isVenueStaff(member.venue_id))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      const { data: plan } = await admin.from("membership_plans").select("price").eq("id", member.plan_id).maybeSingle()
      if (!plan) return NextResponse.json({ error: "Paket tidak ditemukan" }, { status: 404 })
      ownerId = member.user_id; venueId = member.venue_id; amount = Number(plan.price); refType = "membership"; refId = member.id
    } else if (bookingId) {
      const { data: booking } = await admin.from("bookings").select("id, user_id, venue_id, final_price, status").eq("id", bookingId).maybeSingle()
      if (!booking) return NextResponse.json({ error: "Booking tidak ditemukan" }, { status: 404 })
      if (booking.user_id !== user.id && !(await isVenueStaff(booking.venue_id))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      if (booking.status !== "pending") return NextResponse.json({ error: "Booking tidak menunggu pembayaran" }, { status: 409 })
      ownerId = booking.user_id; venueId = booking.venue_id; amount = Number(booking.final_price); refId = booking.id
    } else {
      return NextResponse.json({ error: "bookingId atau membership wajib" }, { status: 400 })
    }

    if (!(amount >= 10000)) return NextResponse.json({ error: "Nominal pembayaran tidak valid" }, { status: 400 })

    const invoiceNumber = `STD-${refId.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
    const { error: pe } = await admin.from("payment_records").insert({
      user_id: ownerId, venue_id: venueId, reference_type: refType, reference_id: refId,
      amount, status: "pending", doku_invoice_id: invoiceNumber,
    })
    if (pe) return NextResponse.json({ error: "Gagal membuat catatan pembayaran" }, { status: 500 })

    const result = await createDokuPayment({
      amount, invoiceNumber,
      itemName: itemName || "Stadione",
      customerName: user.name, customerEmail: user.email,
      callbackUrl: `${getAppPublicUrl()}/my-bookings`,
    })

    return NextResponse.json({ success: true, payment_url: result.payment_url, invoice: invoiceNumber, amount })
  } catch (e: any) {
    console.error("[payment/create]", e?.message)
    return NextResponse.json({ error: "Gagal membuat pembayaran" }, { status: 502 })
  }
}
