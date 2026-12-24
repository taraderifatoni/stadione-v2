"use client"

import { useEffect, useState } from "react"
import { Calendar, DollarSign, Users } from "lucide-react"
import { C } from "@/lib/design"
import { formatRupiah } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader } from "@/components/admin/AdminUI"

interface TopVenue {
  id: string
  name?: string | null
}

const NUMBER_FONT = `"Barlow Condensed", "Barlow", system-ui, sans-serif`

export default function AdminReports() {
  const [stats, setStats] = useState<{ revenue: number; bookings: number; members: number; topVenues: TopVenue[] }>({
    revenue: 0,
    bookings: 0,
    members: 0,
    topVenues: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/admin/platform-data?kind=reports")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("gagal"))))
      .then((d: { revenue: number; bookings: number; members: number; topVenues: Array<{ name?: string | null }> }) => {
        setStats({
          revenue: Number(d.revenue || 0),
          bookings: Number(d.bookings || 0),
          members: Number(d.members || 0),
          topVenues: (d.topVenues || []).map((v, i) => ({ id: `${i}-${v.name || "venue"}`, name: v.name })),
        })
      })
      .catch(() => setError("Gagal memuat laporan platform. Coba muat ulang beberapa saat lagi."))
      .finally(() => setLoading(false))
  }, [])

  const kpis = [
    { icon: DollarSign, label: "Pendapatan", value: formatRupiah(stats.revenue) },
    { icon: Calendar, label: "Total booking", value: stats.bookings.toLocaleString("id-ID") },
    { icon: Users, label: "Total member", value: stats.members.toLocaleString("id-ID") },
  ]

  const columns: AdminColumn<TopVenue>[] = [
    { key: "rank", label: "#", width: 60, render: (v) => stats.topVenues.indexOf(v) + 1 },
    { key: "name", label: "Venue", render: (v) => <span style={{ fontWeight: 600 }}>{v.name || "Venue"}</span> },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Laporan" subtitle="Total sepanjang waktu seluruh platform" />
      {error && <AdminErrorBanner message={error} />}
      {loading ? (
        <AdminLoadingState label="Memuat laporan analitik…" count={3} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {kpis.map((k) => (
              <div key={k.label} style={{ background: C.surface, borderRadius: 14, padding: "16px 18px", border: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: C.textSec, fontWeight: 600 }}>{k.label}</span>
                  <k.icon size={16} color={C.primaryLight} aria-hidden />
                </div>
                <div style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 34, lineHeight: 1, color: C.text, whiteSpace: "nowrap" }}>{k.value}</div>
              </div>
            ))}
          </div>

          <h3 style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.textMuted, margin: "24px 0 10px" }}>Venue terbaru</h3>
          <AdminDataTable columns={columns} rows={stats.topVenues} emptyText="Belum ada venue terdaftar." />
        </>
      )}
    </div>
  )
}
