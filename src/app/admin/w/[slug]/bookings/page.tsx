"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Calendar, Clock } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatDateId, formatRupiah, formatShortTime } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

interface WorkspaceBookingRow {
  id: string
  booking_date?: string | null
  start_time?: string | null
  end_time?: string | null
  total_hours?: number | null
  final_price?: number | string | null
  status?: string | null
}

export default function WorkspaceBookings() {
  const { slug } = useParams<{ slug: string }>()
  const [bookings, setBookings] = useState<WorkspaceBookingRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("venues")
      .select("id")
      .eq("slug", slug)
      .single()
      .then(({ data }) => {
        if (!data) {
          setLoading(false)
          return
        }
        supabase
          .from("bookings")
          .select("*")
          .eq("venue_id", data.id)
          .order("booking_date", { ascending: false })
          .limit(20)
          .then(({ data: b }) => {
            setBookings(Array.isArray(b) ? (b as WorkspaceBookingRow[]) : [])
            setLoading(false)
          })
      })
  }, [slug])

  const todayStr = new Date().toISOString().split("T")[0]
  const todayCount = bookings.filter((b) => b.booking_date === todayStr).length
  const pendingCount = bookings.filter((b) => b.status === "pending").length

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat jadwal booking…" count={4} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 16 }}>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: `${C.primary}18`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Calendar size={14} color={C.primaryLight} />
                </div>
                <span style={{ fontSize: 12, color: C.textMuted }}>Booking hari ini</span>
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>{todayCount}</div>
            </div>
            <div style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: "#FFB30018",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Clock size={14} color="#FFB300" />
                </div>
                <span style={{ fontSize: 12, color: C.textMuted }}>Menunggu konfirmasi</span>
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>{pendingCount}</div>
            </div>
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Booking Terbaru</div>
          {bookings.length === 0 ? (
            <AdminEmptyState
              icon={Calendar}
              title="Belum ada booking masuk"
              description="Pesanan lapangan dari pemain akan langsung tampil di daftar ini."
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
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                    marginBottom: 6,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>
                      {formatDateId(b.booking_date)}
                    </div>
                    <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                      {formatShortTime(b.start_time)}–{formatShortTime(b.end_time)} ({b.total_hours || 0} jam)
                    </div>
                  </div>
                  <AdminStatusBadge status={b.status} />
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: C.accent }}>
                  {formatRupiah(b.final_price)}
                </div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  )
}
