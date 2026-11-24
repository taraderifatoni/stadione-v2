/** Explicit refund response classification. No client-side settlement writes, ever. */
export type RefundUi = { kind: "pending" | "success" | "failure"; message: string }

const FAIL = "Refund gagal atau status tidak dapat dipastikan. Tidak ada perubahan status lokal."

export function classifyRefundResponse(status: number, body: unknown, parseError = false): RefundUi {
  if (parseError) return { kind: "failure", message: FAIL + " Respons server tidak valid." }
  const b = (body || {}) as Record<string, unknown>
  // An error status is authoritative even if the body claims pending.
  if (status >= 400 || status === 0) {
    const detail = typeof b.error === "string" ? b.error : `HTTP ${status || "tanpa status"}`
    return { kind: "failure", message: `${FAIL} (${detail})` }
  }
  if (status === 202 || b.pending === true) {
    return { kind: "pending", message: "Refund belum dikonfirmasi di aplikasi ini; hasil provider masih tertunda. Jangan ajukan refund ulang. Hubungi pengelola venue (manager) untuk verifikasi manual." }
  }
  if (status >= 200 && status < 300 && b.success === true) {
    if (b.reconciled) return { kind: "success", message: "Refund dikonfirmasi dan diselesaikan server." }
    if (b.duplicate) return { kind: "success", message: "Refund sudah tercatat server sebelumnya." }
    return { kind: "success", message: "Refund dikonfirmasi server dan selesai." }
  }
  const detail = typeof b.error === "string" ? b.error : `HTTP ${status || "tanpa status"}`
  return { kind: "failure", message: `${FAIL} (${detail})` }
}

export function classifyRefundNetworkError(): RefundUi {
  return { kind: "failure", message: FAIL + " Gagal menghubungi server; coba lagi." }
}
