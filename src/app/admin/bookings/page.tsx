"use client"

import { useEffect, useState } from "react"
import { Calendar } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatDateId, formatRupiah, formatShortTime } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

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

export default function AdminBookings() {
  const [bookings, setBookings] = useState<AdminBookingRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("bookings")
      .select("*, courts(name), venues(name, slug)")
      .order("booking_date", { ascending: false })
      .limit(50)
      .then(({ data }) => {
        setBookings(Array.isArray(data) ? (data as AdminBookingRow[]) : [])
        setLoading(false)
      })
  }, [])

  const total = bookings.reduce((s, b) => s + Number(b.final_price || 0), 0)

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat daftar booking…" count={4} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 16 }}>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Total Booking</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>
                {bookings.length.toLocaleString("id-ID")}
              </div>
            </div>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Pendapatan</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: C.accent, wordBreak: "break-word" }}>
                {formatRupiah(total)}
              </div>
            </div>
          </div>

          {bookings.length === 0 ? (
            <AdminEmptyState
              icon={Calendar}
              title="Belum ada booking"
              description="Pesanan lapangan dari semua venue akan tampil di sini setelah ada transaksi masuk."
              actionLabel="Kelola venue"
              actionHref="/admin/venues"
            />
          ) : (
            bookings.map((b) => (
              <div
                key={b.id}
                style={{
                  background: C.surface,
                  borderRadius: 14,
                  padding: 14,
                  border: `1px solid ${C.border}`,
                  marginBottom: 8,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: C.text,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {b.venues?.name || "Venue"} · {b.courts?.name || "Lapangan"}
                  </div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                    {formatDateId(b.booking_date)} · {formatShortTime(b.start_time)}–{formatShortTime(b.end_time)}
                  </div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.accent, marginBottom: 4 }}>
                    {formatRupiah(b.final_price)}
                  </div>
                  <AdminStatusBadge status={b.status} />
                </div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  )
}
