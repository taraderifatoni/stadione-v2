/**
 * Stadione berbagi database Supabase dan tabel `notifications` dengan produk lain (Beautifio).
 * Semua pembacaan/penandaan notifikasi di sisi Stadione WAJIB disaring ke jenis milik Stadione,
 * supaya notifikasi produk lain tidak muncul di lonceng, daftar, atau terhitung sebagai belum dibaca.
 * Daftar ini harus selaras dengan `NotificationType` di src/types dan jenis lama yang masih ditulis.
 */
export const STADIONE_NOTIFICATION_TYPES = [
  "booking.confirmed", "booking.reminder", "booking.cancelled",
  "waitlist.available", "waitlist.expired",
  "membership.activated", "membership.expired", "membership.renewed", "membership.frozen", "membership.upgraded", "membership.downgraded",
  "visit_package.low", "visit_package.empty",
  "checkin.success",
  "enrollment.confirmed", "enrollment.payment_due",
  "raport.published", "raport.coach_signed", "raport.director_signed",
  "session.changed", "attendance.recorded", "student.absent",
  "payment.success", "payment.failed", "payment.receipt",
  "shift.opened", "shift.closed_with_discrepancy", "shift.auto_closed",
  "refund.requested", "refund.approved", "refund.rejected",
  "walkin_booking.success",
  "venue.onboarding_review", "venue.approved", "venue.rejected",
  "platform.discount_new", "platform.fee_changed", "venue.churn_warning",
  "staff.invite", "staff.invite_accepted", "staff.role_changed", "staff.removed",
  "user.suspended", "promo.available",
  "merch.orders_open",
  "merch.order_new", "merch.order_decided", "merch.nego_offer", "merch.nego_answer", "merch.delay_notice",
  "merch.cs_needed", "merch.cs_choice", "merch.chat", "merch.mediation_open", "merch.mediation_ready", "merch.reprint",
  "cs.reply", "cs.new",
  // jenis lama yang masih ditulis Stadione (mis. callback pembayaran)
  "booking", "payment", "payment_issue", "membership", "raport", "shift",
] as const
