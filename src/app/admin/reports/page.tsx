"use client"

import { useEffect, useState } from "react"
import { Building2, Calendar, DollarSign, TrendingUp, Users } from "lucide-react"
import { C } from "@/lib/design"
import { formatRupiahCompact } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface PaymentAmount {
  amount?: number | string | null
}

interface TopVenue {
  name?: string | null
}

const REPORT_HEADERS = {
  apikey: "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc4NTI1MjYwMCwiZXhwIjo0OTQwOTI2MjAwLCJyb2xlIjoiYW5vbiJ9.WoeLAuy5jLAlVVQfKJKIIrb870Bt3ZwKtmyBvvksLBY",
}

export default function AdminReports() {
  const [stats, setStats] = useState<{ revenue: number; bookings: number; members: number; checkins: number; topVenues: TopVenue[] }>({
    revenue: 0,
    bookings: 0,
    members: 0,
    checkins: 0,
    topVenues: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    Promise.all([
      fetch("https://api.stadione.pro/rest/v1/payment_records?select=amount&status=eq.paid", { headers: REPORT_HEADERS }).then((r) => r.json()),
      fetch("https://api.stadione.pro/rest/v1/bookings?select=id", { headers: REPORT_HEADERS }).then((r) => r.json()),
      fetch("https://api.stadione.pro/rest/v1/members?select=id", { headers: REPORT_HEADERS }).then((r) => r.json()),
      fetch("https://api.stadione.pro/rest/v1/venues?select=name&order=created_at.desc&limit=10", { headers: REPORT_HEADERS }).then((r) => r.json()),
    ])
      .then(([pay, bk, mb, vn]) => {
        const payList = Array.isArray(pay) ? (pay as PaymentAmount[]) : []
        const bkList = Array.isArray(bk) ? bk : []
        const mbList = Array.isArray(mb) ? mb : []
        const vnList = Array.isArray(vn) ? (vn as TopVenue[]) : []
        setStats({
          revenue: payList.reduce((s, p) => s + Number(p.amount || 0), 0),
          bookings: bkList.length,
          members: mbList.length,
          checkins: 0,
          topVenues: vnList,
        })
      })
      .catch(() => {
        setError("Gagal memuat laporan platform. Coba muat ulang beberapa saat lagi.")
      })
      .finally(() => setLoading(false))
  }, [])

  const cards = [
    { icon: DollarSign, label: "Pendapatan", value: formatRupiahCompact(stats.revenue), color: "#4CAF50", compact: false },
    { icon: Calendar, label: "Total Booking", value: stats.bookings.toLocaleString("id-ID"), color: C.primaryLight, compact: false },
    { icon: Users, label: "Total Member", value: stats.members.toLocaleString("id-ID"), color: C.accent, compact: false },
    { icon: TrendingUp, label: "Pertumbuhan", value: "Belum tersedia", color: C.primaryLight, compact: true },
  ]

  return (
    <div style={{ padding: 16 }}>
      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat laporan analitik…" count={3} />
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
                      background: `${s.color || C.primary}18`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <s.icon size={14} color={s.color || C.primaryLight} />
                  </div>
                  <span style={{ fontSize: 12, color: C.textMuted }}>{s.label}</span>
                </div>
                <div style={{ fontSize: s.compact ? 14 : 20, fontWeight: 700, color: s.compact ? C.textMuted : C.text }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Venue Terbaru</div>
          {stats.topVenues.length === 0 ? (
            <AdminEmptyState
              icon={Building2}
              title="Belum ada data venue"
              description="Daftar venue terbaru akan tampil di sini setelah ada venue yang terdaftar."
              actionLabel="Kelola venue"
              actionHref="/admin/venues"
            />
          ) : (
            <div style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, padding: "4px 14px" }}>
              {stats.topVenues.map((v, i) => (
                <div
                  key={`${v.name || "venue"}-${i}`}
                  style={{
                    padding: "12px 0",
                    borderBottom: i === stats.topVenues.length - 1 ? "none" : `1px solid ${C.border}44`,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 14, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {v.name || "Venue"}
                  </span>
                  <span style={{ fontSize: 12, color: C.textMuted, flexShrink: 0 }}>#{i + 1}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
