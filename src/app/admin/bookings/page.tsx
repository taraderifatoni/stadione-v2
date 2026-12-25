"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatClock, formatDayShort, formatRupiah } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader, AdminStatusBadge } from "@/components/admin/AdminUI"

interface AdminBookingRow {
  id: string
  user_id?: string | null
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
  const [view, setView] = useState<"all" | "venue">("all")
  const [date, setDate] = useState("")
  // Baris dari tautan "Buka booking" di Beranda. Dibaca sekali saat halaman dibuka.
  const [names, setNames] = useState<Record<string, string>>({})
  const [focusId] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("booking") || ""))

  useEffect(() => {
    const supabase = createClient()
    const todayWib = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    supabase
      .from("bookings")
      .select("id, user_id, booking_date, start_time, end_time, final_price, status, courts(name), venues(name, slug)")
      .gte("booking_date", todayWib)
      .order("booking_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(300)
      .then(({ data, error: err }) => {
        if (err) setError("Gagal memuat booking. Muat ulang halaman.")
        const rows = Array.isArray(data) ? (data as AdminBookingRow[]) : []
        rows.sort((a, b) => `${a.booking_date}${a.start_time}`.localeCompare(`${b.booking_date}${b.start_time}`))
        setBookings(rows)
        setLoading(false)
        const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[]
        if (ids.length > 0) {
          fetch(`/api/admin/people?ids=${ids.join(",")}`)
            .then((r) => (r.ok ? r.json() : { names: {} }))
            .then((body: { names: Record<string, string> }) => setNames(body.names || {}))
            .catch(() => setNames({}))
        }
      })
  }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return bookings.filter((b) => {
      if (status !== "all" && b.status !== status) return false
      if (date && b.booking_date !== date) return false
      if (!needle) return true
      return [b.venues?.name, b.courts?.name].some((v) => (v || "").toLowerCase().includes(needle))
    })
  }, [bookings, query, status, date])

  const revenue = bookings.filter((b) => PAID.includes(String(b.status))).reduce((s, b) => s + Number(b.final_price || 0), 0)

  const columns: AdminColumn<AdminBookingRow>[] = [
    { key: "customer", label: "Pelanggan", width: 180, render: (b) => <span style={{ fontWeight: 600 }}>{b.user_id ? names[b.user_id] || "Memuat…" : "Tanpa nama"}</span> },
    { key: "date", label: "Tanggal", width: 150, render: (b) => formatDayShort(b.booking_date) },
    { key: "time", label: "Jam", width: 130, render: (b) => `${formatClock(b.start_time)} – ${formatClock(b.end_time)}` },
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
        <input
          type="date"
          lang="id-ID"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Filter tanggal"
          style={{ minHeight: 40, padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 }}
        />
        <div role="group" aria-label="Tampilan" style={{ display: "inline-flex", border: `1px solid ${C.border}`, borderRadius: 10, overflow: "hidden" }}>
          {([["all", "Semua"], ["venue", "Per venue"]] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              aria-pressed={view === key}
              style={{ minHeight: 40, padding: "0 14px", fontSize: 14, fontWeight: 700, border: 0, cursor: "pointer", background: view === key ? C.primary : C.surface, color: view === key ? "#FFFFFF" : C.textSec }}
            >
              {label}
            </button>
          ))}
        </div>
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
        view === "all" ? (
          <AdminDataTable
            columns={columns}
            rows={filtered}
            emptyText="Tidak ada booking yang cocok."
            maxHeight="calc(100vh - 260px)"
            highlightId={focusId || undefined}
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {[...new Set(filtered.map((b) => b.venues?.name || "Venue tanpa nama"))].map((venueName) => (
              <section key={venueName} aria-label={venueName}>
                <h2 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: "0 0 8px" }}>
                  {venueName} <span style={{ fontWeight: 500, color: C.textMuted, fontSize: 13 }}>· {filtered.filter((b) => (b.venues?.name || "Venue tanpa nama") === venueName).length} booking</span>
                </h2>
                <AdminDataTable
                  columns={columns.filter((c) => c.key !== "venue")}
                  rows={filtered.filter((b) => (b.venues?.name || "Venue tanpa nama") === venueName)}
                  emptyText="Tidak ada booking."
                  highlightId={focusId || undefined}
                />
              </section>
            ))}
          </div>
        )
      )}
      <div style={{ marginTop: 8, fontSize: 12, color: C.textMuted }}>Menampilkan {filtered.length} dari {bookings.length} booking terbaru.</div>
    </div>
  )
}
