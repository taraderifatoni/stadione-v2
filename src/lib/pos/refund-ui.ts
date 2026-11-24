/** Explicit refund response classification. No client-side settlement writes, ever. */
export type RefundUi = { kind: "pending" | "success" | "failure"; message: string }

const FAIL = "Refund gagal atau status tidak dapat dipastikan. Tidak ada perubahan status lokal."

export function classifyRefundResponse(status: number, body: unknown, parseError = false): RefundUi {
  if (parseError) return { kind: "failure", message: FAIL + " Respons server tidak valid." }
  if (status === 202 || (body as any)?.pending === true) {
    return { kind: "pending", message: "Refund masih diproses provider. Dana belum dikurangi; status akan diverifikasi ulang server." }
  }
  if (status >= 200 && status < 300 && (body as any)?.success === true) {
    if ((body as any).reconciled) return { kind: "success", message: "Refund dikonfirmasi dan diselesaikan server." }
    if ((body as any).duplicate) return { kind: "success", message: "Refund sudah tercatat server sebelumnya." }
    return { kind: "success", message: "Refund diterima server dan sedang diproses." }
  }
  const detail = typeof (body as any)?.error === "string" ? (body as any).error : `HTTP ${status || "tanpa status"}`
  return { kind: "failure", message: `${FAIL} (${detail})` }
}

export function classifyRefundNetworkError(): RefundUi {
  return { kind: "failure", message: FAIL + " Gagal menghubungi server; coba lagi." }
}
