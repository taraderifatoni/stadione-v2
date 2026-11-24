/** Exact browser recovery handler, injectable for real-handler tests. */
export interface Unresolved { bookingId: string; invoice: string; requestId: string }
export type NoticeKind = "success" | "error" | "pending"

export interface RecoveryDeps {
  fetch: typeof fetch
  setLoading: (v: boolean) => void
  setMsg: (v: string) => void
  setMsgType: (v: NoticeKind) => void
  clearUnresolved: () => void
  loadTransactions: () => Promise<void>
  loadSlots?: (courtId: string, date: string) => Promise<void> | void
  selectedCourtId?: string | null
  bookingDate: string
}

export async function verifyUnresolved(deps: RecoveryDeps, u: Unresolved | null): Promise<void> {
  // Booking identity alone is sufficient; the server resolves durable correlation.
  if (!u || (!u.invoice && !u.bookingId)) {
    deps.setMsg("Referensi checkout tidak tersedia. Hubungi kasir; jangan bayar ulang.")
    deps.setMsgType("error")
    return
  }
  deps.setLoading(true)
  deps.setMsg("")
  let terminalClear = false
  try {
    const res = await deps.fetch("/api/payment/status", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invoice: u.invoice, bookingId: u.bookingId, requestId: u.requestId }),
    })
    const raw = await res.text()
    let body: any = null
    try { body = raw ? JSON.parse(raw) : null } catch { body = null }
    if (!res.ok || !body?.ok) {
      deps.setMsg("Verifikasi tidak dapat diselesaikan. Status tetap belum terkonfirmasi; jangan bayar ulang.")
      deps.setMsgType("error")
      return
    }
    const ref = body.invoice || u.bookingId
    if (["paid", "failed", "refunded"].includes(body.status)) {
      const label = body.status === "paid" ? "terverifikasi lunas"
        : body.status === "refunded" ? "terverifikasi direfund" : "ditolak server"
      terminalClear = true
      deps.setMsg(`Pembayaran ${label} (ref ${ref}).`)
      deps.setMsgType(body.status === "paid" ? "success" : "error")
    } else if (body.status === "unknown") {
      deps.setMsg(`Server belum memiliki korespondensi untuk ref ${ref}. Hubungi kasir; jangan bayar ulang.`)
      deps.setMsgType("error")
    } else {
      deps.setMsg(`Pembayaran masih belum terkonfirmasi (ref ${ref}). Jangan bayar ulang.`)
      deps.setMsgType("pending")
    }
  } catch {
    deps.setMsg("Verifikasi gagal dihubungi. Status tetap belum terkonfirmasi; jangan bayar ulang.")
    deps.setMsgType("error")
  } finally {
    // No court may be selected yet: optional refresh must never throw or strand loading.
    if (deps.selectedCourtId && deps.loadSlots) {
      try { await deps.loadSlots(deps.selectedCourtId, deps.bookingDate) } catch { /* optional */ }
    }
    try { await deps.loadTransactions() } catch { /* optional */ }
    if (terminalClear) deps.clearUnresolved()
    deps.setLoading(false)
  }
}
