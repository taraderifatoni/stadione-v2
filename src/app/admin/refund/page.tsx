"use client"

import { useCallback, useEffect, useState } from "react"
import { C } from "@/lib/design"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader } from "@/components/admin/AdminUI"

interface Item {
  id: string; kind: string; reason: string | null; created_at: string; venue: string | null
  amount: number | null; invoice: string | null; payer: string; reference_type: string
}

const rupiah = (n: number | null) => (n === null ? "-" : `Rp ${n.toLocaleString("id-ID")}`)
const JENIS: Record<string, string> = {
  paid_enrollment_full: "Akademi: bayar masuk saat kuota penuh",
  paid_slot_taken: "Booking: slot sudah diambil orang lain",
  paid_booking_cancelled: "Booking: sudah dibatalkan",
  paid_confirm_failed: "Booking: gagal dikonfirmasi",
}

/** Pembayaran yang uangnya sudah masuk tetapi tidak bisa diterapkan: perlu refund atau tindakan admin. Tandai selesai setelah di-refund. */
export default function AdminRefund() {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")

  const load = useCallback(() => {
    fetch("/api/admin/refund").then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
      .then((b) => setItems(Array.isArray(b.items) ? b.items : [])).catch(() => setError("Gagal memuat daftar refund. Muat ulang halaman."))
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => { load() }, [load])

  async function done(id: string) {
    setBusy(id); setError("")
    const r = await fetch("/api/admin/refund", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) })
    setBusy("")
    if (!r.ok) { setError("Gagal menandai selesai, coba lagi."); return }
    load()
  }

  const columns: AdminColumn<Item>[] = [
    { key: "payer", label: "Pembayar", render: (i) => <span style={{ fontWeight: 600 }}>{i.payer}</span> },
    { key: "amount", label: "Jumlah", align: "right", width: 130, render: (i) => rupiah(i.amount) },
    { key: "reason", label: "Alasan", render: (i) => <span><strong style={{ color: C.text }}>{JENIS[i.kind] || i.kind}.</strong> {i.reason}<br /><span style={{ color: C.textMuted, fontSize: 12 }}>{i.venue || "-"} · Invoice {i.invoice || "-"} · {new Date(i.created_at).toLocaleString("id-ID")}</span></span> },
    { key: "act", label: "", align: "right", width: 150, render: (i) => (
      <button type="button" disabled={busy === i.id} onClick={() => done(i.id)} style={{ padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontWeight: 700, cursor: "pointer" }}>
        {busy === i.id ? "Menyimpan…" : "Tandai selesai"}
      </button>
    ) },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Refund & pembayaran bermasalah" subtitle={loading ? "Memuat…" : items.length ? `${items.length} perlu ditindak. Refund dilakukan dari dashboard pembayaran, lalu tandai selesai di sini.` : "Tidak ada yang perlu ditindak."} />
      {error && <AdminErrorBanner message={error} />}
      {loading ? <AdminLoadingState label="Memuat daftar refund…" count={3} /> : <AdminDataTable columns={columns} rows={items} emptyText="Tidak ada pembayaran bermasalah." />}
    </div>
  )
}
