"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { BarChart3 } from "lucide-react"
import { useVenue } from "../layout"
import { C } from "@/lib/design"
import { createClient } from "@/lib/supabase/client"
import {
  buildWorkspaceHref,
  formatDateId,
  formatRupiah,
  formatShortTime,
} from "@/components/admin/admin-helpers"
import { withCourtName } from "@/lib/admin/booking-courts"
import {
  AdminEmptyState,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

interface ReportBookingRow {
  id: string
  booking_date?: string | null
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  status?: string | null
  courts?: { name?: string | null } | null
}

export default function WorkspaceReports() {
  const { slug } = useParams<{ slug: string }>()
  const ctx = useVenue()
  const [bookings, setBookings] = useState<ReportBookingRow[]>([])
  const [shiftCount, setShiftCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!ctx) return
    const supabase = createClient()
    const vid = ctx.venue.id
    Promise.all([
      supabase
        .from("bookings")
        .select("*, court_slots(courts(name))")
        .eq("venue_id", vid)
        .order("booking_date", { ascending: false })
        .limit(30),
      supabase
        .from("shifts")
        .select("*")
        .eq("venue_id", vid)
        .order("created_at", { ascending: false })
        .limit(10),
    ]).then(([b, s]) => {
      setBookings(Array.isArray(b.data) ? (b.data as Array<Record<string, unknown>>).map((row) => withCourtName(row) as unknown as ReportBookingRow) : [])
      setShiftCount(Array.isArray(s.data) ? s.data.length : 0)
      setLoading(false)
    })
  }, [ctx])

  const totalBooking = bookings.reduce((s, b) => s + Number(b.final_price || 0), 0)
  const confirmedBookings = bookings.filter((b) => b.status === "confirmed").length

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat laporan venue…" count={4} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 16 }}>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Total Booking</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>{bookings.length}</div>
              <div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>
                {confirmedBookings} dikonfirmasi · {shiftCount} shift tercatat
              </div>
            </div>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Pendapatan Booking</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: C.accent, wordBreak: "break-word" }}>
                {formatRupiah(totalBooking)}
              </div>
            </div>
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Booking Terbaru</div>
          {bookings.length === 0 ? (
            <AdminEmptyState
              icon={BarChart3}
              title="Belum ada transaksi booking"
              description="Ringkasan pendapatan dan daftar booking terbaru venue Anda akan tampil di sini."
              actionLabel="Lihat halaman booking"
              actionHref={buildWorkspaceHref(slug, "bookings")}
            />
          ) : (
            bookings.slice(0, 10).map((b) => (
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
                    {b.courts?.name || "Lapangan"}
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
