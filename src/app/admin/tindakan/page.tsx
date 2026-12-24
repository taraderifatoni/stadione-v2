"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ClipboardCheck, Shirt } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatRupiah, formatShortTime } from "@/components/admin/admin-helpers"
import { AdminErrorBanner, AdminLoadingState, AdminStatusBadge } from "@/components/admin/AdminUI"

// Tiga kolom satu halaman: Booking (jadwal), Merch (kanban produksi), Kemitraan (antrean keputusan).
// Pembayaran tidak pernah berubah karena kartu diseret. Semua perubahan lewat tombol dengan konfirmasi.

interface BookingRow {
  id: string
  booking_date?: string | null
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  status?: string | null
  courts?: { name?: string | null } | null
  venues?: { name?: string | null } | null
}

interface MerchOrder {
  id: string
  kind?: string | null
  state?: string | null
  total_idr?: number | string | null
  invoice?: string | null
}

interface VenueApplication {
  id: string
  venue_name?: string | null
  city?: string | null
  status?: string | null
  created_at?: string | null
}

const MERCH_STAGES: Array<{ key: string; label: string }> = [
  { key: "paid", label: "Dibayar, siap produksi" },
  { key: "in_production", label: "Sedang produksi" },
  { key: "shipped", label: "Dikirim" },
  { key: "delivered", label: "Selesai" },
]

const panel: React.CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14 }
const columnTitle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: C.textMuted,
  margin: 0,
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <div style={{ padding: "18px 16px", fontSize: 14, color: C.textMuted }}>{children}</div>
}

function Column({ id, title, count, children, footer }: { id: string; title: string; count: number; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} style={{ ...panel, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${C.border}` }}>
        <h2 id={id} style={{ ...columnTitle, color: C.text }}>{title}</h2>
        <span style={{ fontSize: 13, fontWeight: 700, color: C.textSec, background: C.elevated, borderRadius: 999, padding: "2px 10px" }}>{count}</span>
      </div>
      <div style={{ flex: 1, minHeight: 200 }}>{children}</div>
      {footer && <div style={{ borderTop: `1px solid ${C.border}`, padding: "10px 16px" }}>{footer}</div>}
    </section>
  )
}

function Card({ children, href }: { children: React.ReactNode; href?: string }) {
  const style: React.CSSProperties = {
    display: "block",
    textDecoration: "none",
    color: C.text,
    background: C.elevated,
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: "10px 12px",
    margin: "10px 12px 0",
  }
  return href ? <Link href={href} style={style}>{children}</Link> : <div style={style}>{children}</div>
}

export default function TindakanPage() {
  const [bookings, setBookings] = useState<BookingRow[]>([])
  const [merchOrders, setMerchOrders] = useState<MerchOrder[]>([])
  const [applications, setApplications] = useState<VenueApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const today = useMemo(() => todayWib(), [])

  useEffect(() => {
    const supabase = createClient()
    const bookingsQ = supabase
      .from("bookings")
      .select("id, booking_date, start_time, end_time, final_price, status, courts(name), venues(name)")
      .or(`booking_date.eq.${today},status.eq.pending`)
      .order("booking_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(200)

    Promise.all([
      bookingsQ,
      fetch("/api/merch/admin").then((r) => (r.ok ? r.json() : Promise.reject(new Error("merch")))),
      fetch("/api/admin/venue-applications").then((r) => (r.ok ? r.json() : Promise.reject(new Error("apps")))),
    ])
      .then(([b, merch, apps]) => {
        if (b.error) throw new Error("bookings")
        setBookings(Array.isArray(b.data) ? (b.data as BookingRow[]) : [])
        setMerchOrders(Array.isArray(merch?.orders) ? merch.orders : [])
        setApplications(Array.isArray(apps?.applications) ? apps.applications : [])
      })
      .catch(() => setError("Sebagian data gagal dimuat. Muat ulang halaman, atau cek hak akses Anda."))
      .finally(() => setLoading(false))
  }, [today])

  const todaySchedule = bookings.filter((b) => b.booking_date === today)
  const pendingBookings = bookings.filter((b) => b.status === "pending")
  const pendingApps = applications.filter((a) => a.status === "pending")

  return (
    <div style={{ padding: "20px 28px 40px" }}>
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2, color: C.text, margin: 0 }}>Perlu ditindak</h2>
        <p style={{ fontSize: 14, color: C.textMuted, margin: "4px 0 0" }}>Booking hari ini, produksi Merch, dan pengajuan kemitraan dalam satu halaman.</p>
      </div>

      {pendingBookings.length > 0 && (
        <div role="status" style={{ ...panel, borderColor: "#7A4B00", background: C.warningBg, padding: "12px 16px", marginBottom: 16, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, color: C.text }}>
            <strong>{pendingBookings.length} booking menunggu pembayaran.</strong> Hubungi venue atau pelanggan bila perlu, status pembayaran tidak diubah dari halaman ini.
          </span>
          <Link href="/admin/bookings" style={{ fontSize: 13, fontWeight: 700, color: C.primaryLight, textDecoration: "none" }}>Lihat booking</Link>
        </div>
      )}

      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat daftar tindakan…" count={3} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3" style={{ gap: 16, alignItems: "start" }}>
          <Column id="col-booking" title="Booking" count={todaySchedule.length} footer={<Link href="/admin/bookings" style={{ fontSize: 13, fontWeight: 600, color: C.primaryLight, textDecoration: "none" }}>Semua booking</Link>}>
            <div style={{ padding: "8px 0" }}>
              <div style={{ padding: "4px 16px 6px", fontSize: 12, color: C.textMuted }}>Jadwal hari ini</div>
              {todaySchedule.length === 0 ? (
                <EmptyLine>Belum ada booking untuk hari ini.</EmptyLine>
              ) : (
                todaySchedule.map((b) => (
                  <div key={b.id} style={{ display: "grid", gridTemplateColumns: "78px minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "10px 16px", borderTop: `1px solid ${C.border}` }}>
                    <span style={{ fontWeight: 800, fontSize: 16, color: C.text }}>{formatShortTime(b.start_time)}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.courts?.name || "Lapangan"}</span>
                      <span style={{ display: "block", fontSize: 12, color: C.textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.venues?.name || "Venue"} · {formatRupiah(b.final_price)}</span>
                    </span>
                    <AdminStatusBadge status={b.status} />
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: "8px 0", borderTop: `1px solid ${C.border}` }}>
              <div style={{ padding: "4px 16px 6px", fontSize: 12, color: C.textMuted }}>Perlu keputusan</div>
              {pendingBookings.length === 0 ? (
                <EmptyLine>Tidak ada booking yang menunggu keputusan.</EmptyLine>
              ) : (
                pendingBookings.slice(0, 20).map((b) => (
                  <div key={b.id} style={{ padding: "8px 16px", borderTop: `1px solid ${C.border}`, fontSize: 13, color: C.textSec }}>
                    {b.booking_date} · {formatShortTime(b.start_time)} · {b.venues?.name || "Venue"}
                  </div>
                ))
              )}
            </div>
          </Column>

          <Column id="col-merch" title="Merch · produksi" count={merchOrders.filter((o) => MERCH_STAGES.some((s) => s.key === o.state)).length} footer={<Link href="/merch/admin" style={{ fontSize: 13, fontWeight: 600, color: C.primaryLight, textDecoration: "none" }}>Buka konsol Merch</Link>}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "6px 0 10px" }}>
              {MERCH_STAGES.map((stage) => {
                const items = merchOrders.filter((o) => o.state === stage.key)
                return (
                  <div key={stage.key}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px 0", fontSize: 12, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      <span>{stage.label}</span>
                      <span>{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                      <div style={{ padding: "6px 16px 4px", fontSize: 13, color: C.textMuted }}>Kosong</div>
                    ) : (
                      items.slice(0, 8).map((o) => (
                        <Card key={o.id} href={`/merch/orders/${o.id}`}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <span style={{ fontSize: 14, fontWeight: 600 }}>{o.invoice || `Pesanan ${o.id.slice(0, 8)}`}</span>
                            <span style={{ fontSize: 13, color: C.textSec }}>{formatRupiah(o.total_idr)}</span>
                          </div>
                          <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{o.kind || "Pesanan"}</div>
                        </Card>
                      ))
                    )}
                  </div>
                )
              })}
              <div style={{ padding: "10px 16px 0", fontSize: 12, color: C.textMuted }}>
                Kartu tidak bisa diseret. Pindah tahap dilakukan di konsol Merch, supaya status pembayaran tetap tercatat.
              </div>
            </div>
          </Column>

          <Column id="col-kemitraan" title="Kemitraan dan pendaftaran" count={pendingApps.length} footer={<Link href="/admin/venue-applications" style={{ fontSize: 13, fontWeight: 600, color: C.primaryLight, textDecoration: "none" }}>Semua pengajuan</Link>}>
            <div style={{ padding: "6px 0 10px" }}>
              <div style={{ padding: "4px 16px 6px", fontSize: 12, color: C.textMuted }}>Pengajuan venue menunggu</div>
              {pendingApps.length === 0 ? (
                <EmptyLine>Tidak ada pengajuan venue yang menunggu.</EmptyLine>
              ) : (
                pendingApps.slice(0, 20).map((a) => (
                  <Card key={a.id} href="/admin/venue-applications">
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <ClipboardCheck size={15} color={C.primaryLight} aria-hidden />
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{a.venue_name || "Venue baru"}</span>
                    </div>
                    <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{a.city || "Kota belum diisi"}</div>
                  </Card>
                ))
              )}
              <div style={{ padding: "14px 16px 4px", fontSize: 12, color: C.textMuted }}>Mitra Merch dan pendaftaran Akademi masuk ke kolom ini setelah datanya dihubungkan.</div>
              <div style={{ padding: "6px 16px 4px", fontSize: 13 }}>
                <Link href="/merch/admin" style={{ color: C.primaryLight, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Shirt size={14} aria-hidden /> Vendor mitra di konsol Merch
                </Link>
              </div>
            </div>
          </Column>
        </div>
      )}
    </div>
  )
}
