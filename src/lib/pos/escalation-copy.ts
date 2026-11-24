// Stable, user-facing Indonesian copy for split-reservation confirmation issues.
// Raw RPC / permission diagnostics never leave the sanitized technical log.

export function confirmationDiagnosticCode(detail: string | null | undefined): "AUTH" | "STATE" | "OTHER" {
  const d = detail || ""
  if (/permission/i.test(d)) return "AUTH"
  if (/pending|status/i.test(d)) return "STATE"
  return "OTHER"
}

export function reservationPrecheckMessage(paymentDetails: unknown, reference: string): string {
  const d = (paymentDetails && typeof paymentDetails === "object" ? paymentDetails : {}) as Record<string, unknown>
  const ref = String(d.invoice || reference || "").trim()
  if (d.doku_status === "UNCONFIRMED") {
    return `Masih ada pembayaran DOKU belum terkonfirmasi (ref ${ref}). Jangan bayar ulang; gunakan Verifikasi Status.`
  }
  return `Reservasi belum dikonfirmasi (ref ${ref}). Jangan bayar ulang; hubungi pengelola venue (manager) untuk konfirmasi manual.`
}

export function reservationConfirmationFailureMessage(bookingId: string): string {
  return `Tender tersimpan tetapi reservasi belum dikonfirmasi. Jangan bayar ulang; hubungi pengelola venue (manager) dengan referensi booking ${bookingId} untuk konfirmasi manual.`
}
