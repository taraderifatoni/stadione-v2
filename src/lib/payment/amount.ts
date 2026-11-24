/** Server-derived payment amount. Never trusts a client-supplied number. */
export function resolvePaymentAmount(source: {
  bookingFinalPrice?: number | string | null
  planPrice?: number | string | null
}): number {
  const raw = source.bookingFinalPrice ?? source.planPrice
  const amount = typeof raw === "string" ? Number(raw) : raw
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount server-side tidak tersedia atau tidak valid")
  }
  return amount
}

export function buildDokuInvoice(referenceId: string, at: Date = new Date()): string {
  return `INV-${referenceId.slice(0, 8)}-${at.getTime().toString(36).toUpperCase()}`
}
