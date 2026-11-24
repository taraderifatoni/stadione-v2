import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createDokuRefund } from "@/lib/doku/refund"
import { getSessionUser, getUserVenueRole } from "@/lib/auth"

export async function POST(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Butuh sesi login" }, { status: 401 })

  const body = await request.json().catch(() => null) as {
    transactionId?: string
    reason?: string
    customerBankCode?: string
    customerBankAccount?: string
    customerBankName?: string
  } | null
  if (!body?.transactionId) return NextResponse.json({ error: "transactionId wajib" }, { status: 400 })

  const supabase = createAdminClient()
  const { data: txn } = await supabase.from("pos_transactions")
    .select("*, shifts(venue_id), bookings(user_id)").eq("id", body.transactionId).maybeSingle()
  if (!txn) return NextResponse.json({ error: "Transaksi tidak ditemukan" }, { status: 404 })

  const venueId = txn.shifts?.venue_id
  if (!venueId) return NextResponse.json({ error: "Venue transaksi tidak ditemukan" }, { status: 409 })
  const role = await getUserVenueRole(user.id, venueId)
  if (role !== "owner" && role !== "manager") {
    return NextResponse.json({ error: "Tidak berhak melakukan refund" }, { status: 403 })
  }

  let customerEmail = ""
  let customerName = "Customer"
  if (txn.bookings?.user_id) {
    const { data: u } = await supabase.from("auth.users").select("email").eq("id", txn.bookings.user_id).maybeSingle()
    customerEmail = u?.email || ""
    customerName = u?.email?.split("@")[0] || "Customer"
  }

  const needsProviderRefund = ["qris", "transfer", "debit", "doku"].includes(txn.payment_method)
  const { data: paymentRecord } = await supabase.from("payment_records")
    .select("doku_invoice_id").eq("reference_id", txn.reference_id || txn.booking_id).maybeSingle()
  const originalInvoiceNumber = paymentRecord?.doku_invoice_id
  if (needsProviderRefund && !originalInvoiceNumber) {
    return NextResponse.json({ error: "Invoice asal tidak ditemukan; refund tidak diproses" }, { status: 409 })
  }

  let refundResult: any = null
  if (needsProviderRefund) {
    try {
      refundResult = body.customerBankCode && body.customerBankAccount && body.customerBankName
        ? await createDokuRefund({
            originalInvoiceNumber,
            amount: Number(txn.amount),
            reason: body.reason || "Refund from POS",
            customerName, customerEmail,
            bankCode: body.customerBankCode,
            bankAccountNumber: body.customerBankAccount,
            bankAccountName: body.customerBankName,
          })
        : await createDokuRefund({
            originalInvoiceNumber,
            amount: Number(txn.amount),
            reason: body.reason || "Refund from POS",
            customerName, customerEmail,
            deliveryChannel: "EMAIL",
          })
    } catch (e) {
      // Fail closed: no local approval when the provider refund did not succeed.
      return NextResponse.json({ error: "Refund provider gagal; tidak ada perubahan status" }, { status: 502 })
    }
  }

  await supabase.from("pos_transactions").update({
    status: "refunded",
    payment_details: {
      ...(txn.payment_details || {}),
      refund_reason: body.reason,
      refund_at: new Date().toISOString(),
      refund_id: refundResult?.refund_id || null,
      refund_url: refundResult?.refund_url || null,
    },
  }).eq("id", body.transactionId)

  if (txn.booking_id) {
    await supabase.from("bookings").update({ status: "cancelled" }).eq("id", txn.booking_id)
  }

  await supabase.from("refunds").insert({
    pos_transaction_id: body.transactionId,
    requested_by: user.id,
    approved_by: user.id,
    reason: body.reason || "Refund from POS",
    amount: Number(txn.amount),
    status: "approved",
    resolved_at: new Date().toISOString(),
  })

  return NextResponse.json({
    success: true,
    refund_id: refundResult?.refund_id || null,
    refund_url: refundResult?.refund_url || null,
  })
}
