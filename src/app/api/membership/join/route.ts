import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createDokuPayment, getAppPublicUrl } from "@/lib/doku/client"
import { getRequestUser } from "@/lib/booking/server-booking"
import { membershipEndDate } from "@/lib/membership-dates"

/**
 * POST /api/membership/join { planId }
 * Creates a PENDING membership + payment and returns the DOKU payment_url. The membership only
 * becomes active in the DOKU callback after payment is confirmed. Price comes from membership_plans.
 */
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Silakan login dulu" }, { status: 401 })

  let body: { planId?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const planId = String(body.planId || "")
  if (!planId) return NextResponse.json({ error: "planId wajib" }, { status: 400 })

  const admin = createAdminClient()
  const { data: plan } = await admin.from("membership_plans")
    .select("id, venue_id, name, price, billing_cycle, is_active").eq("id", planId).eq("is_active", true).maybeSingle()
  if (!plan) return NextResponse.json({ error: "Paket tidak ditemukan" }, { status: 404 })
  const amount = Math.round(Number(plan.price))
  if (!(amount >= 10000)) return NextResponse.json({ error: "Nominal paket tidak valid" }, { status: 400 })

  // Already active/frozen at this venue → nothing to buy; stale pending ones are replaced
  const { data: existing } = await admin.from("members").select("id, status")
    .eq("user_id", user.id).eq("venue_id", plan.venue_id).in("status", ["active", "frozen", "pending"])
  if (existing?.some((m) => m.status !== "pending")) {
    return NextResponse.json({ error: "Kamu sudah menjadi member di gym ini" }, { status: 409 })
  }
  for (const m of existing || []) {
    await admin.from("members").update({ status: "cancelled" }).eq("id", m.id).eq("status", "pending")
  }

  const today = new Date().toISOString().slice(0, 10)
  const { data: member, error: me } = await admin.from("members").insert({
    user_id: user.id, venue_id: plan.venue_id, plan_id: plan.id,
    start_date: today, end_date: membershipEndDate(today, plan.billing_cycle), status: "pending",
  }).select("id").single()
  if (me || !member) return NextResponse.json({ error: "Gagal membuat pendaftaran" }, { status: 500 })

  const invoiceNumber = `STD-${member.id.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
  const { error: pe } = await admin.from("payment_records").insert({
    user_id: user.id, venue_id: plan.venue_id, reference_type: "membership", reference_id: member.id,
    amount, status: "pending", doku_invoice_id: invoiceNumber,
  })
  if (pe) {
    await admin.from("members").update({ status: "cancelled" }).eq("id", member.id)
    return NextResponse.json({ error: "Gagal membuat catatan pembayaran" }, { status: 500 })
  }

  try {
    const doku = await createDokuPayment({
      amount, invoiceNumber, itemName: `Membership ${plan.name}`,
      customerName: user.name, customerEmail: user.email,
      callbackUrl: `${getAppPublicUrl()}/fitness`,
    })
    if (!doku.payment_url) throw new Error("DOKU tidak mengembalikan payment_url")
    return NextResponse.json({ success: true, memberId: member.id, invoice: invoiceNumber, amount, payment_url: doku.payment_url })
  } catch (e) {
    console.error("[membership/join] DOKU error", e instanceof Error ? e.message : e)
    await admin.from("members").update({ status: "cancelled" }).eq("id", member.id)
    await admin.from("payment_records").update({ status: "failed" }).eq("doku_invoice_id", invoiceNumber)
    return NextResponse.json({ error: "Gagal membuat pembayaran, coba lagi" }, { status: 502 })
  }
}
