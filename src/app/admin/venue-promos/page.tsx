"use client"

import { useEffect, useMemo, useState } from "react"
import { C } from "@/lib/design"
import { formatDateId } from "@/components/admin/admin-helpers"
import { AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader, AdminStatusBadge, type AdminColumn } from "@/components/admin/AdminUI"

type PromoRow = {
  id: string; code: string; venue_id: string; discount_type: string; discount_value: number
  min_booking_hours: number | null; valid_until: string | null; current_usage: number | null; max_usage: number | null
  is_active: boolean | null; venues?: { name?: string | null } | Array<{ name?: string | null }> | null
}

export default function AdminVenuePromos() {
  const [rows, setRows] = useState<PromoRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/admin/venue-promos")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("gagal"))))
      .then((d: { items: PromoRow[] }) => setRows(d.items || []))
      .catch(() => setError("Gagal memuat promo mitra. Coba muat ulang beberapa saat lagi."))
      .finally(() => setLoading(false))
  }, [])

  const venueName = (r: PromoRow) => {
    const v = Array.isArray(r.venues) ? r.venues[0] : r.venues
    return v?.name || "Venue tanpa nama"
  }

  const columns: AdminColumn<PromoRow>[] = useMemo(() => [
    { key: "code", label: "Kode", render: (r) => <span style={{ fontWeight: 700, letterSpacing: "0.04em" }}>{r.code}</span> },
    { key: "venue", label: "Venue yang menanggung", render: (r) => venueName(r) },
    { key: "value", label: "Potongan", align: "right", width: 120, render: (r) => (r.discount_type === "fixed" ? `Rp ${Number(r.discount_value).toLocaleString("id-ID")}` : `${r.discount_value}%`) },
    { key: "min", label: "Min. jam", align: "right", width: 100, render: (r) => r.min_booking_hours ?? 0 },
    { key: "until", label: "Berlaku s/d", width: 150, render: (r) => formatDateId(r.valid_until) },
    { key: "usage", label: "Terpakai", align: "right", width: 130, render: (r) => `${r.current_usage || 0} / ${r.max_usage || "tanpa batas"}` },
    { key: "active", label: "Status", width: 110, render: (r) => <AdminStatusBadge status={r.is_active ? "active" : "inactive"} /> },
  ], [])

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Promo mitra" subtitle="Promo yang ditanggung venue. Potongannya mengurangi hak venue. Halaman ini hanya membaca." />
      <div style={{ marginBottom: 14, padding: "10px 14px", borderRadius: 12, border: `1px solid ${C.border}`, background: C.surface, fontSize: 13, color: C.textMuted }}>
        Promo platform (ditanggung Stadione) ada di menu Platform. Promo patungan belum tersedia.
      </div>
      {error && <AdminErrorBanner message={error} />}
      {loading ? <AdminLoadingState label="Memuat promo mitra…" count={3} /> : <AdminDataTable columns={columns} rows={rows} emptyText="Belum ada promo mitra." />}
    </div>
  )
}
