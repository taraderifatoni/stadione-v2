"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Building2, Calendar, DollarSign, Shield, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { buildWorkspaceHref, formatRupiahCompact } from "@/components/admin/admin-helpers"
import { AdminEmptyState, AdminLoadingState } from "@/components/admin/AdminUI"

interface PlatformVenue {
  id: string
  name: string
  slug: string
  city?: string | null
  status?: string | null
}

export default function PlatformAdminPage() {
  const [stats, setStats] = useState({ venues: 0, users: 0, bookings: 0, revenue: 0 })
  const [venueList, setVenueList] = useState<PlatformVenue[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from("venues").select("id, name, slug, city, status").eq("status", "active").limit(20),
      supabase.from("bookings").select("id,final_price", { count: "exact" }),
      supabase.from("venue_roles").select("user_id", { count: "exact", head: true }),
      supabase.from("bookings").select("final_price"),
    ]).then(([v, b, vr, bp]) => {
      const prices = Array.isArray(bp.data) ? (bp.data as Array<{ final_price?: number | string | null }>) : []
      const totalRev = prices.reduce((s, x) => s + Number(x.final_price || 0), 0)
      const venues = Array.isArray(v.data) ? (v.data as PlatformVenue[]) : []
      setStats({ venues: venues.length, users: vr.count || 0, bookings: b.count || 0, revenue: totalRev })
      setVenueList(venues)
      setLoading(false)
    })
  }, [])

  const cards = [
    { icon: Building2, label: "Venue Aktif", value: stats.venues.toLocaleString("id-ID"), color: C.primaryLight },
    { icon: Users, label: "Pengguna", value: stats.users.toLocaleString("id-ID"), color: "#4CAF50" },
    { icon: Calendar, label: "Booking", value: stats.bookings.toLocaleString("id-ID"), color: C.accent },
    { icon: DollarSign, label: "Pendapatan", value: formatRupiahCompact(stats.revenue), color: "#FFB300" },
  ]

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat ringkasan platform…" count={4} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 20 }}>
            {cards.map((s, i) => (
              <div key={i} style={{ background: C.surface, borderRadius: 14, padding: 14, border: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: `${s.color}18`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <s.icon size={14} color={s.color} />
                  </div>
                  <span style={{ fontSize: 12, color: C.textMuted }}>{s.label}</span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Semua Venue Aktif</div>
          {venueList.length === 0 ? (
            <AdminEmptyState
              icon={Building2}
              title="Belum ada venue aktif"
              description="Venue yang aktif akan ditampilkan di sini untuk akses cepat ke ruang kerja masing-masing."
              actionLabel="Cek pengajuan venue"
              actionHref="/admin/venue-applications"
            />
          ) : (
            venueList.map((v) => (
              <Link
                key={v.id}
                href={buildWorkspaceHref(v.slug)}
                style={{
                  textDecoration: "none",
                  background: C.surface,
                  borderRadius: 14,
                  padding: "12px 14px",
                  border: `1px solid ${C.border}`,
                  marginBottom: 8,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 54,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <Building2 size={17} color={C.primaryLight} style={{ flexShrink: 0 }} />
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
                      {v.name}
                    </div>
                    <div style={{ fontSize: 12, color: C.textMuted }}>{v.city || "Kota belum diisi"}</div>
                  </div>
                </div>
                <Shield size={15} color={C.accent} style={{ flexShrink: 0 }} />
              </Link>
            ))
          )}
        </>
      )}
    </div>
  )
}
