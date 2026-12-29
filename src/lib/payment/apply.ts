import type { SupabaseClient } from "@supabase/supabase-js"
import { membershipEndDate } from "../membership-dates.ts"

/**
 * Effects of a verified payment, shared by the DOKU webhook and the pull-based reconciler.
 * No framework imports on purpose: this file is unit tested against an in-memory database.
 */

export interface PaymentRow {
  id: string
  user_id: string
  reference_type: string
  reference_id: string
  amount: number | string
  status: string
  doku_invoice_id?: string | null
  venue_id?: string | null
}

export type ConfirmResult = "confirmed" | "revived" | "already" | "slot_taken" | "cancelled_by_user" | "error"

type IssueKind = "paid_slot_taken" | "paid_booking_cancelled" | "paid_confirm_failed" | "paid_enrollment_full"

/** Records money that arrived but could not be applied, and tells venue owners/managers in-app. */
export async function recordPaymentIssue(
  admin: SupabaseClient,
  args: { payment?: PaymentRow; referenceType: string; referenceId: string; venueId: string | null; kind: IssueKind; detail: string }
) {
  console.error(`[payment] ISSUE ${args.kind} ${args.referenceType}=${args.referenceId}: ${args.detail}`)
  const { error } = await admin.from("payment_issues").insert({
    payment_id: args.payment?.id ?? null, venue_id: args.venueId, reference_type: args.referenceType,
    reference_id: args.referenceId, kind: args.kind, detail: args.detail,
  })
  if (error && (error as { code?: string }).code === "23505") return // already open for this reference
  if (args.kind === "paid_enrollment_full") {
    // Akademi tanpa pemilik terdaftar: admin platform yang me-refund, jadi mereka dikabari juga.
    const { data: admins } = await admin.from("venue_roles").select("user_id").eq("role", "platform_admin")
    for (const a of (admins || []) as { user_id: string }[]) {
      await admin.from("notifications").insert({
        user_id: a.user_id, type: "payment_issue", is_read: false, title: "Perlu refund: pendaftaran akademi",
        body: `${args.detail} Invoice ${args.payment?.doku_invoice_id ?? "-"}. Buka Refund & pembayaran bermasalah di admin.`, link: "/admin/refund",
      })
    }
  }
  if (!args.venueId) return
  const { data: staff } = await admin.from("venue_roles").select("user_id")
    .eq("venue_id", args.venueId).in("role", ["owner", "manager"])
  for (const s of (staff || []) as { user_id: string }[]) {
    await admin.from("notifications").insert({
      user_id: s.user_id, type: "payment_issue", is_read: false,
      title: "Pembayaran masuk tapi booking bermasalah",
      body: `${args.detail} Invoice ${args.payment?.doku_invoice_id ?? "-"}. Cek dan lakukan refund atau jadwal ulang.`,
    })
  }
}

/**
 * Confirms a booking after a verified payment.
 *  - pending                          -> confirmed
 *  - cancelled by the unpaid-hold release -> revived if the slot is still free (DB exclusion constraint decides)
 *  - cancelled by the buyer / a failed payment -> NOT revived, reported as an issue (money needs a refund)
 */
export async function confirmPaidBooking(admin: SupabaseClient, bookingId: string, payment?: PaymentRow): Promise<ConfirmResult> {
  const { data: booking } = await admin.from("bookings")
    .select("id, venue_id, status, cancelled_reason, promo_id").eq("id", bookingId).maybeSingle()
  if (!booking) return "error"
  const venueId = booking.venue_id as string | null

  let revived = false
  if (booking.status !== "pending") {
    if (booking.status !== "cancelled") return "already"
    if (booking.cancelled_reason !== "unpaid_timeout") {
      await recordPaymentIssue(admin, {
        payment, referenceType: "booking", referenceId: bookingId, venueId, kind: "paid_booking_cancelled",
        detail: "Pelanggan membayar untuk booking yang sudah dibatalkan, jadi tidak otomatis dipulihkan.",
      })
      return "cancelled_by_user"
    }
    revived = true
  }

  const patch = { status: "confirmed", cancelled_reason: null, updated_at: new Date().toISOString() }
  const { data: moved, error } = await admin.from("bookings").update(patch)
    .eq("id", bookingId).eq("status", revived ? "cancelled" : "pending").select("promo_id").maybeSingle()
  if (error) {
    const slotTaken = (error as { code?: string }).code === "23P01"
    await recordPaymentIssue(admin, {
      payment, referenceType: "booking", referenceId: bookingId, venueId,
      kind: slotTaken ? "paid_slot_taken" : "paid_confirm_failed",
      detail: slotTaken ? "Pembayaran diterima setelah slot dipesan orang lain." : "Booking gagal dikonfirmasi setelah pembayaran diterima.",
    })
    return slotTaken ? "slot_taken" : "error"
  }
  if (!moved) return "already" // someone else confirmed it between our read and write
  if (moved.promo_id) {
    const { data: promo } = await admin.from("promos").select("current_usage").eq("id", moved.promo_id).maybeSingle()
    if (promo) await admin.from("promos").update({ current_usage: (promo.current_usage || 0) + 1 }).eq("id", moved.promo_id)
  }
  return revived ? "revived" : "confirmed"
}

/**
 * Moves a payment pending -> paid (compare-and-set) and, only for the caller that wins, applies the effects.
 * A webhook and a status check racing for the same invoice therefore apply effects exactly once.
 */
export async function settlePaid(
  admin: SupabaseClient,
  payment: PaymentRow,
  opts: { paidAt?: string; raw?: unknown; channel?: string }
): Promise<"applied" | "duplicate"> {
  const { data: moved } = await admin.from("payment_records").update({
    status: "paid", paid_at: opts.paidAt || new Date().toISOString(), doku_callback_raw: opts.raw ?? null,
  }).eq("id", payment.id).eq("status", "pending").select("id").maybeSingle()
  if (!moved) return "duplicate"

  let overQuota = false
  if (payment.reference_type === "booking") {
    await confirmPaidBooking(admin, payment.reference_id, payment)
  } else if (payment.reference_type === "enrollment") {
    // Aktifkan lewat fungsi database yang memeriksa kuota lagi (kunci baris program). Bila tahanan sudah habis dan kuota penuh:
    // pendaftaran tidak diaktifkan, masuk daftar refund.
    const { data: r } = await admin.rpc("academy_confirm_paid", { p_enrollment: payment.reference_id })
    if (r === "over_quota") {
      overQuota = true
      await recordPaymentIssue(admin, {
        payment, referenceType: "enrollment", referenceId: payment.reference_id, venueId: payment.venue_id ?? null, kind: "paid_enrollment_full",
        detail: `Pembayaran Rp ${Number(payment.amount).toLocaleString("id-ID")} masuk setelah tahanan habis dan kuota penuh. Refund penuh.`,
      })
    }
  } else if (payment.reference_type === "membership") {
    const { data: m } = await admin.from("members").select("plan_id, status").eq("id", payment.reference_id).maybeSingle()
    if (m && ["pending", "cancelled", "expired"].includes(m.status)) {
      const { data: plan } = await admin.from("membership_plans").select("billing_cycle").eq("id", m.plan_id).maybeSingle()
      const today = new Date().toISOString().slice(0, 10)
      await admin.from("members").update({
        status: "active", start_date: today, end_date: membershipEndDate(today, plan?.billing_cycle),
      }).eq("id", payment.reference_id)
    }
  }
  await admin.from("notifications").insert(overQuota ? {
    user_id: payment.user_id, type: "payment", title: "Pembayaran diterima, tempat sudah penuh", is_read: false,
    body: "Pembayaranmu masuk setelah batas waktu dan kuota sudah penuh. Uangmu dikembalikan penuh oleh admin.",
  } : {
    user_id: payment.user_id, type: "payment", title: "Pembayaran Berhasil", is_read: false,
    body: `Pembayaran Rp ${Number(payment.amount).toLocaleString("id-ID")}${opts.channel ? ` via ${opts.channel}` : ""} berhasil.`,
  })
  return "applied"
}

/** Payment ended without money (failed / expired): record it and release what it was holding. */
export async function settleFailed(admin: SupabaseClient, payment: PaymentRow, status: "failed" | "expired", raw?: unknown): Promise<boolean> {
  const { data: moved } = await admin.from("payment_records")
    .update({ status, doku_callback_raw: raw ?? null }).eq("id", payment.id).eq("status", "pending").select("id").maybeSingle()
  if (!moved) return false
  if (payment.reference_type === "booking") {
    await admin.from("bookings").update({ status: "cancelled", cancelled_reason: "payment_failed", updated_at: new Date().toISOString() })
      .eq("id", payment.reference_id).eq("status", "pending")
  } else if (payment.reference_type === "membership") {
    await admin.from("members").update({ status: "cancelled" }).eq("id", payment.reference_id).eq("status", "pending")
  } else if (payment.reference_type === "enrollment") {
    // Bayar gagal/kedaluwarsa: lepas tempat yang ditahan.
    await admin.from("enrollments").update({ status: "dropped" }).eq("id", payment.reference_id).eq("status", "unpaid")
  }
  return true
}
