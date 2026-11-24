import { NextRequest, NextResponse } from "next/server"
import { createDokuPayment } from "@/lib/doku/client"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSessionUser, getUserVenueRole } from "@/lib/auth"
import { resolvePaymentAmount, buildDokuInvoice } from "@/lib/payment/amount"

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as {
    bookingId?: string
    referenceType?: string
    referenceId?: string
    itemName?: string
    userName?: string
    userEmail?: string
  } | null
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })

  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Butuh sesi login" }, { status: 401 })

  const referenceId = body.referenceId || body.bookingId
  if (!referenceId) return NextResponse.json({ error: "Referensi pembayaran wajib" }, { status: 400 })

  const supabase = createAdminClient()
  let userId = ""
  let venueId = ""
  let amountSource: { bookingFinalPrice?: number | string | null; planPrice?: number | string | null } = {}

  if (body.referenceType === "membership") {
    const { data: member } = await supabase.from("members")
      .select("user_id, venue_id, plan_id").eq("id", referenceId).maybeSingle()
    if (!member) return NextResponse.json({ error: "Member tidak ditemukan" }, { status: 404 })
    userId = member.user_id
    venueId = member.venue_id
    if (member.plan_id) {
      const { data: plan } = await supabase.from("membership_plans")
        .select("price").eq("id", member.plan_id).maybeSingle()
      amountSource = { planPrice: plan?.price }
    }
  } else if (body.bookingId) {
    const { data: booking } = await supabase.from("bookings")
      .select("user_id, venue_id, final_price").eq("id", body.bookingId).maybeSingle()
    if (!booking) return NextResponse.json({ error: "Booking tidak ditemukan" }, { status: 404 })
    userId = booking.user_id
    venueId = booking.venue_id
    amountSource = { bookingFinalPrice: booking.final_price }
  } else {
    return NextResponse.json({ error: "Jenis referensi tidak didukung" }, { status: 400 })
  }

  const role = userId === user.id ? "owner_ref" : await getUserVenueRole(user.id, venueId)
  if (role !== "owner_ref" && role !== "owner" && role !== "manager") {
    return NextResponse.json({ error: "Tidak berhak membayar referensi ini" }, { status: 403 })
  }

  let amount: number
  try { amount = resolvePaymentAmount(amountSource) } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 })
  }

  const invoiceNumber = buildDokuInvoice(referenceId)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://stadione.pro"
  const result = await createDokuPayment({
    amount,
    invoiceNumber,
    itemName: body.itemName || "Stadione Pembayaran",
    customerName: body.userName || user.email || "Customer",
    customerEmail: body.userEmail || user.email || "customer@stadione.pro",
    callbackUrl: `${siteUrl}/my-bookings`,
  })

  if (!result.payment_url) {
    return NextResponse.json({ error: "Payment URL tidak tersedia" }, { status: 502 })
  }

  await supabase.from("payment_records").insert({
    user_id: userId, venue_id: venueId,
    reference_type: body.referenceType || "booking", reference_id: referenceId,
    amount, status: "pending", doku_invoice_id: invoiceNumber,
  })

  return NextResponse.json({ success: true, payment_url: result.payment_url, invoice: invoiceNumber })
}
