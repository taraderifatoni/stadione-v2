"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatDayShort, formatRupiah, formatShortTime } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader, AdminStatusBadge } from "@/components/admin/AdminUI"

interface AdminBookingRow {
  id: string
  booking_date?: string | null
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  status?: string | null
  courts?: { name?: string | null } | null
  venues?: { name?: string | null; slug?: string | null } | null
}

const PAID = ["paid", "confirmed", "completed"]

export default function AdminBookings() {
  const [bookings, setBookings] = useState<AdminBookingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("all")

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("bookings")
      .select("id, booking_date, start_time, end_time, final_price, status, courts(name), venues(name, slug)")
      .order("booking_date", { ascending: false })
      .order("start_time", { ascending: false })
      .limit(200)
      .then(({ data, error: err }) => {
        if (err) setError("Gagal memuat booking. Muat ulang halaman.")
        setBookings(Array.isArray(data) ? (data as AdminBookingRow[]) : [])
        setLoading(false)
      })
  }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return bookings.filter((b) => {
      if (status !== "all" && b.status !== status) return false
      if (!needle) return true
      return [b.venues?.name, b.courts?.name].some((v) => (v || "").toLowerCase().includes(needle))
    })
  }, [bookings, query, status])

  const revenue = bookings.filter((b) => PAID.includes(String(b.status))).reduce((s, b) => s + Number(b.final_price || 0), 0)

  const columns: AdminColumn<AdminBookingRow>[] = [
    { key: "date", label: "Tanggal", width: 150, render: (b) => formatDayShort(b.booking_date) },
    { key: "time", label: "Jam", width: 130, render: (b) => `${formatShortTime(b.start_time)} – ${formatShortTime(b.end_time)}` },
    { key: "venue", label: "Venue", render: (b) => <span style={{ fontWeight: 600 }}>{b.venues?.name || "-"}</span> },
    { key: "court", label: "Lapangan", width: 160, render: (b) => b.courts?.name || "-" },
    { key: "price", label: "Harga", align: "right", width: 140, render: (b) => <span style={{ whiteSpace: "nowrap" }}>{formatRupiah(b.final_price)}</span> },
    { key: "status", label: "Status", align: "left", width: 150, render: (b) => <AdminStatusBadge status={b.status} /> },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Booking" subtitle={`${bookings.length} booking terbaru · pendapatan lunas ${formatRupiah(revenue)}`} />

      {error && <AdminErrorBanner message={error} />}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari venue atau lapangan…"
          aria-label="Cari booking"
          style={{ flex: "1 1 260px", minHeight: 40, padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 }}
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter status"
          style={{ minHeight: 40, padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 }}
        >
          <option value="all">Semua status</option>
          <option value="pending">Menunggu</option>
          <option value="confirmed">Dikonfirmasi</option>
          <option value="paid">Dibayar</option>
          <option value="completed">Selesai</option>
          <option value="cancelled">Dibatalkan</option>
        </select>
      </div>

      {loading ? (
        <AdminLoadingState label="Memuat daftar booking…" count={4} />
      ) : (
        <AdminDataTable columns={columns} rows={filtered} emptyText="Tidak ada booking yang cocok." maxHeight="calc(100vh - 260px)" />
      )}
      <div style={{ marginTop: 8, fontSize: 12, color: C.textMuted }}>Menampilkan {filtered.length} dari {bookings.length} booking terbaru.</div>
    </div>
  )
}
