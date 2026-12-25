"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { SegmentTabs } from "@/components/admin/SegmentTabs"
import { createClient } from "@/lib/supabase/client"
import { formatDateId, formatRupiah } from "@/components/admin/admin-helpers"
import { AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader, type AdminColumn } from "@/components/admin/AdminUI"

type BookerRow = { id: string; userId: string; bookings: number; paidIdr: number; last: string }
type MemberRow = { id: string; user_id: string | null; status: string | null; end_date: string | null; plan: string; venue: string }

const PAID_BOOKING = ["paid", "confirmed", "completed"]

function CustomersView() {
  const [bookers, setBookers] = useState<BookerRow[]>([])
  const [members, setMembers] = useState<MemberRow[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const searchParams = useSearchParams()
  const [section, setSection] = useState<"pemesan" | "member">(searchParams.get("tab") === "member" ? "member" : "pemesan")
  const [error, setError] = useState("")

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from("bookings").select("user_id, booking_date, final_price, status").not("user_id", "is", null).order("booking_date", { ascending: false }).limit(1000),
      supabase.from("members").select("id, user_id, status, end_date, membership_plans(name), venues(name)").order("created_at", { ascending: false }).limit(300),
    ]).then(([b, m]) => {
      if (b.error || m.error) setError("Gagal memuat pelanggan. Muat ulang halaman.")
      const map = new Map<string, BookerRow>()
      for (const row of (b.data || []) as Array<{ user_id: string; booking_date: string; final_price: number | string | null; status: string }>) {
        const cur = map.get(row.user_id) || { id: row.user_id, userId: row.user_id, bookings: 0, paidIdr: 0, last: "" }
        cur.bookings += 1
        if (PAID_BOOKING.includes(row.status)) cur.paidIdr += Number(row.final_price || 0)
        if (!cur.last || row.booking_date > cur.last) cur.last = row.booking_date
        map.set(row.user_id, cur)
      }
      const list = [...map.values()].sort((x, y) => y.paidIdr - x.paidIdr)
      setBookers(list)
      const mem = ((m.data || []) as Array<{ id: string; user_id: string | null; status: string | null; end_date: string | null; membership_plans: { name?: string } | Array<{ name?: string }> | null; venues: { name?: string } | Array<{ name?: string }> | null }>).map((r) => ({
        id: r.id,
        user_id: r.user_id,
        status: r.status,
        end_date: r.end_date,
        plan: (Array.isArray(r.membership_plans) ? r.membership_plans[0]?.name : r.membership_plans?.name) || "-",
        venue: (Array.isArray(r.venues) ? r.venues[0]?.name : r.venues?.name) || "-",
      }))
      setMembers(mem)
      const ids = [...new Set([...list.map((x) => x.userId), ...mem.map((x) => x.user_id || "")].filter(Boolean))]
      if (ids.length > 0) {
        fetch(`/api/admin/people?ids=${ids.join(",")}`)
          .then((r) => (r.ok ? r.json() : { names: {} }))
          .then((body: { names: Record<string, string> }) => setNames(body.names || {}))
          .catch(() => setNames({}))
      }
    }).finally(() => setLoading(false))
  }, [])

  const bookerColumns: AdminColumn<BookerRow>[] = useMemo(() => [
    { key: "name", label: "Pemesan", render: (r) => <strong>{names[r.userId] || "Memuat…"}</strong> },
    { key: "bookings", label: "Booking", align: "right", width: 110, render: (r) => r.bookings },
    { key: "paid", label: "Total lunas", align: "right", width: 170, render: (r) => formatRupiah(r.paidIdr) },
    { key: "last", label: "Booking terakhir", width: 170, render: (r) => formatDateId(r.last) },
  ], [names])

  const memberColumns: AdminColumn<MemberRow>[] = useMemo(() => [
    { key: "name", label: "Member", render: (r) => <strong>{r.user_id ? names[r.user_id] || "Memuat…" : "Tanpa nama"}</strong> },
    { key: "plan", label: "Paket", render: (r) => r.plan },
    { key: "venue", label: "Venue", render: (r) => r.venue },
    { key: "until", label: "Berlaku s/d", width: 150, render: (r) => formatDateId(r.end_date) },
    { key: "status", label: "Status", width: 130, render: (r) => (r.status === "active" ? "Aktif" : "Kedaluwarsa") },
  ], [names])

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Pelanggan" subtitle="Pemesan lapangan dan member di semua venue" />
      <SegmentTabs active={section} onSelect={(k) => setSection(k as "pemesan" | "member")} tabs={[{ key: "pemesan", label: "Pemesan lapangan" }, { key: "member", label: "Member" }]} />
      {error && <AdminErrorBanner message={error} />}
      {loading ? <AdminLoadingState label="Memuat pelanggan…" count={3} /> : (
        <>
          {section === "pemesan" ? (
            <AdminDataTable columns={bookerColumns} rows={bookers.map((b) => ({ ...b, id: b.userId }))} emptyText="Belum ada pemesan." maxHeight="calc(70vh)" />
          ) : (
            <AdminDataTable columns={memberColumns} rows={members} emptyText="Belum ada member." maxHeight="calc(70vh)" />
          )}
        </>
      )}
    </div>
  )
}


export default function AdminCustomers() {
  return <Suspense fallback={null}><CustomersView /></Suspense>
}
