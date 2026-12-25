"use client"

import { useEffect, useMemo, useState } from "react"
import { Calendar, DollarSign, Shirt, Users } from "lucide-react"
import { C } from "@/lib/design"
import { formatRupiah } from "@/components/admin/admin-helpers"
import { AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader, type AdminColumn } from "@/components/admin/AdminUI"

type MonthRow = { id: string; month: string; bookingCount: number; bookingIdr: number; merchCount: number; merchIdr: number }
type VenueRow = { id: string; venue: string; bookingCount: number; bookingIdr: number }

const NUMBER_FONT = `"Barlow Condensed", "Barlow", system-ui, sans-serif`

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
}

export default function AdminReports() {
  const [stats, setStats] = useState({ revenue: 0, bookings: 0, members: 0, merchIdr: 0 })
  const [monthly, setMonthly] = useState<MonthRow[]>([])
  const [venues, setVenues] = useState<VenueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/admin/platform-data?kind=reports")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("gagal"))))
      .then((d: {
        revenue: number; bookings: number; members: number; merchIdr: number
        monthly: Array<Omit<MonthRow, "id">>; venues: Array<Omit<VenueRow, "id">>
      }) => {
        setStats({ revenue: Number(d.revenue || 0), bookings: Number(d.bookings || 0), members: Number(d.members || 0), merchIdr: Number(d.merchIdr || 0) })
        setMonthly((d.monthly || []).map((m) => ({ ...m, id: m.month })))
        setVenues((d.venues || []).map((v, i) => ({ ...v, id: `${i}-${v.venue}` })))
      })
      .catch(() => setError("Gagal memuat laporan platform. Coba muat ulang beberapa saat lagi."))
      .finally(() => setLoading(false))
  }, [])

  const kpis = [
    { icon: DollarSign, label: "Pendapatan pembayaran", value: formatRupiah(stats.revenue) },
    { icon: Calendar, label: "Total booking", value: stats.bookings.toLocaleString("id-ID") },
    { icon: Shirt, label: "Pendapatan Merch (bersih refund)", value: formatRupiah(stats.merchIdr) },
    { icon: Users, label: "Total member", value: stats.members.toLocaleString("id-ID") },
  ]

  const monthColumns: AdminColumn<MonthRow>[] = useMemo(() => [
    { key: "month", label: "Bulan", render: (r) => <strong>{monthLabel(r.month)}</strong> },
    { key: "bookingCount", label: "Booking", align: "right", render: (r) => r.bookingCount.toLocaleString("id-ID") },
    { key: "bookingIdr", label: "Pendapatan booking", align: "right", render: (r) => formatRupiah(r.bookingIdr) },
    { key: "merchCount", label: "Pesanan Merch", align: "right", render: (r) => r.merchCount.toLocaleString("id-ID") },
    { key: "merchIdr", label: "Pendapatan Merch", align: "right", render: (r) => formatRupiah(r.merchIdr) },
  ], [])

  const venueColumns: AdminColumn<VenueRow>[] = useMemo(() => [
    { key: "venue", label: "Venue", render: (r) => <strong>{r.venue}</strong> },
    { key: "bookingCount", label: "Booking", align: "right", render: (r) => r.bookingCount.toLocaleString("id-ID") },
    { key: "bookingIdr", label: "Pendapatan booking", align: "right", render: (r) => formatRupiah(r.bookingIdr) },
  ], [])

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Laporan" subtitle="Pendapatan booking dan Merch per bulan dan per venue, dari data yang sudah tercatat" />
      {error && <AdminErrorBanner message={error} />}
      {loading ? (
        <AdminLoadingState label="Memuat laporan analitik…" count={3} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((k) => (
              <div key={k.label} style={{ background: C.surface, borderRadius: 14, padding: "16px 18px", border: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: C.textSec, fontWeight: 600 }}>{k.label}</span>
                  <k.icon size={16} color={C.primaryLight} aria-hidden />
                </div>
                <div style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 30, lineHeight: 1, color: C.text, whiteSpace: "nowrap" }}>{k.value}</div>
              </div>
            ))}
          </div>

          <h2 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: "24px 0 10px" }}>Per bulan</h2>
          <AdminDataTable columns={monthColumns} rows={monthly} emptyText="Belum ada transaksi yang tercatat." />

          <h2 style={{ fontSize: 16, fontWeight: 700, color: C.text, margin: "24px 0 10px" }}>Per venue (booking)</h2>
          <AdminDataTable columns={venueColumns} rows={venues} emptyText="Belum ada booking lunas." />
        </>
      )}
    </div>
  )
}
