"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, Calendar, ClipboardCheck, Shirt, Wallet, type LucideIcon } from "lucide-react"
import { C } from "@/lib/design"
import { formatClock, formatDayShort, formatRupiah } from "@/components/admin/admin-helpers"
import { AdminStatusBadge } from "@/components/admin/AdminUI"

interface ScheduleRow {
  id: string
  status?: string | null
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  courts?: { name?: string | null } | null
  venues?: { name?: string | null } | null
}

interface PaymentIssue {
  id: string
  kind: string
  detail?: string | null
  created_at?: string | null
  reference_type?: string | null
  reference_id?: string | null
  venues?: { name?: string | null } | null
}

const ISSUE_LABEL: Record<string, string> = {
  paid_slot_taken: "Slot sudah terisi saat pembayaran masuk",
  paid_booking_cancelled: "Booking sudah dibatalkan sebelum pembayaran masuk",
  paid_confirm_failed: "Konfirmasi pembayaran gagal",
}

interface VenueApplication {
  id: string
  venue_name?: string | null
  city?: string | null
}

interface MerchOrder {
  id: string
  kind?: string | null
  state?: string | null
  total_idr?: number | string | null
  invoice?: string | null
}

interface MerchVendor {
  id: string
  name?: string | null
  city?: string | null
  status?: string | null
}

interface DashboardData {
  venues: number
  bookings: number
  members: number
  students: number
  today: { date: string; bookings: number; revenue: number; schedule: ScheduleRow[] }
  venueApplications: VenueApplication[]
  paymentIssues: PaymentIssue[]
}

const EMPTY: DashboardData = {
  venues: 0,
  bookings: 0,
  members: 0,
  students: 0,
  today: { date: "", bookings: 0, revenue: 0, schedule: [] },
  venueApplications: [],
  paymentIssues: [],
}

// Angka memakai Barlow Condensed ExtraBold (skor, harga, jadwal), sesuai panduan brand.
const NUMBER_FONT = `"Barlow Condensed", "Barlow", system-ui, sans-serif`

const panel: React.CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14 }

const eyebrow: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: C.textMuted,
  margin: 0,
}

const MERCH_STAGES: Array<{ key: string; label: string }> = [
  { key: "paid", label: "Dibayar" },
  { key: "in_production", label: "Produksi" },
  { key: "shipped", label: "Dikirim" },
]

function Kpi({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div style={{ ...panel, padding: "12px 16px", display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
      <span style={{ width: 36, height: 36, borderRadius: 10, background: `${C.primary}33`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon size={18} color={C.primaryLight} aria-hidden />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, color: C.textSec, fontWeight: 600 }}>{label}</div>
        <div style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 28, lineHeight: 1.05, color: C.text, whiteSpace: "nowrap" }}>{value}</div>
        {hint && <div style={{ fontSize: 12, color: C.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{hint}</div>}
      </div>
    </div>
  )
}

function Column({ id, title, count, footer, children }: { id: string; title: string; count: number; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} style={{ ...panel, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }} className="lg:h-full">
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
        <h3 id={id} style={{ ...eyebrow, color: C.text }}>{title}</h3>
        <span style={{ fontSize: 13, fontWeight: 700, color: C.textSec, background: C.elevated, borderRadius: 999, padding: "1px 10px" }}>{count}</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer && <footer style={{ borderTop: `1px solid ${C.border}`, padding: "10px 16px", flexShrink: 0 }}>{footer}</footer>}
    </section>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ padding: "18px 16px", fontSize: 14, color: C.textMuted }}>{children}</div>
}

function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} style={{ fontSize: 13, fontWeight: 700, color: C.primaryLight, textDecoration: "none" }}>{children}</Link>
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData>(EMPTY)
  const [merch, setMerch] = useState<{ orders: MerchOrder[]; vendors: MerchVendor[]; allowed: boolean }>({ orders: [], vendors: [], allowed: true })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const router = useRouter()

  useEffect(() => {
    const dashboard = fetch("/api/admin/dashboard")
      .then(async (r) => {
        const body = await r.json().catch(() => ({}))
        if (r.status === 403) {
          // Pengelola venue (bukan admin platform): langsung ke ruang kerja venuenya.
          const mine = await fetch("/api/admin/my-venues").then((m) => (m.ok ? m.json() : null)).catch(() => null)
          const first = mine?.venues?.[0]
          if (first?.slug) {
            router.replace(`/admin/w/${first.slug}`)
            return
          }
        }
        if (!r.ok) {
          setError(
            r.status === 403
              ? "Beranda platform hanya dapat diakses oleh admin platform. Pilih venue Anda di daftar venue."
              : body.error || "Gagal memuat beranda."
          )
          return
        }
        setData({
          venues: Number(body.venues || 0),
          bookings: Number(body.bookings || 0),
          members: Number(body.members || 0),
          students: Number(body.students || 0),
          today: {
            date: body.today?.date || "",
            bookings: Number(body.today?.bookings || 0),
            revenue: Number(body.today?.revenue || 0),
            schedule: Array.isArray(body.today?.schedule) ? body.today.schedule : [],
          },
          venueApplications: Array.isArray(body.venueApplications) ? body.venueApplications : [],
          paymentIssues: Array.isArray(body.paymentIssues) ? body.paymentIssues : [],
        })
      })
      .catch(() => setError("Gagal terhubung ke server. Coba muat ulang halaman."))

    const merchLoad = fetch("/api/merch/admin")
      .then(async (r) => {
        if (!r.ok) return { orders: [], vendors: [], allowed: false }
        const body = await r.json()
        return {
          orders: Array.isArray(body.orders) ? body.orders : [],
          vendors: Array.isArray(body.vendors) ? body.vendors : [],
          allowed: true,
        }
      })
      .catch(() => ({ orders: [], vendors: [], allowed: false }))
      .then((m) => setMerch(m))

    Promise.all([dashboard, merchLoad]).finally(() => setLoading(false))
  }, [router])

  const pendingVendors = merch.vendors.filter((v) => v.status === "pending")
  const decisions = data.venueApplications.length + pendingVendors.length
  const activeMerch = merch.orders.filter((o) => MERCH_STAGES.some((s) => s.key === o.state)).length
  const dateLabel = data.today.date
    ? new Date(`${data.today.date}T12:00:00+07:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
    : ""

  return (
    <div className="flex flex-col gap-3 p-4 lg:h-[calc(100vh-60px)] lg:overflow-hidden lg:px-6 lg:pb-5 lg:pt-4">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", flexShrink: 0 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2, color: C.text, margin: 0 }}>Hari ini</h2>
        <span style={{ fontSize: 14, color: C.textMuted }}>{dateLabel}</span>
      </div>

      {error && <div role="alert" style={{ ...panel, borderColor: C.danger, background: C.dangerBg, padding: "10px 14px", fontSize: 14, color: C.text, flexShrink: 0 }}>{error}</div>}

      {data.paymentIssues.length > 0 && (
        <div role="alert" style={{ ...panel, borderColor: "#7A4B00", background: C.warningBg, padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8, flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AlertTriangle size={18} color="#FFB300" aria-hidden />
            <span style={{ fontSize: 14, color: C.text, fontWeight: 700 }}>
              {data.paymentIssues.length} pembayaran masuk belum tercatat di booking
            </span>
          </div>
          {data.paymentIssues.slice(0, 5).map((issue) => {
            const label = ISSUE_LABEL[issue.kind] || "Perlu dicek"
            const href = issue.reference_type === "booking" && issue.reference_id ? `/admin/bookings?booking=${issue.reference_id}` : "/admin/bookings"
            return (
              <Link key={issue.id} href={href} style={{ display: "flex", justifyContent: "space-between", gap: 12, textDecoration: "none", color: C.text, fontSize: 13, paddingLeft: 28 }}>
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {issue.venues?.name || "Venue"} · {label}
                </span>
                <span style={{ color: C.primaryLight, fontWeight: 700, whiteSpace: "nowrap" }}>Buka booking</span>
              </Link>
            )
          })}
        </div>
      )}

      <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi icon={Calendar} label="Booking hari ini" value={data.today.bookings.toLocaleString("id-ID")} hint={`${data.venues.toLocaleString("id-ID")} venue terdaftar`} />
        <Kpi icon={Wallet} label="Pendapatan hari ini" value={formatRupiah(data.today.revenue)} hint="Booking lunas dan selesai" />
        <Kpi icon={Shirt} label="Pesanan Merch aktif" value={activeMerch.toLocaleString("id-ID")} hint={merch.allowed ? "Dibayar, produksi, dan dikirim" : "Hanya admin Merch"} />
        <Kpi icon={ClipboardCheck} label="Perlu keputusan" value={decisions.toLocaleString("id-ID")} hint={`${data.venueApplications.length} venue, ${pendingVendors.length} vendor Merch`} />
      </div>

      {loading ? (
        <div style={{ ...panel, padding: 20, fontSize: 14, color: C.textMuted }}>Memuat beranda…</div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-3">
          <Column id="col-booking" title="Booking" count={data.today.schedule.length} footer={<MoreLink href="/admin/bookings">Semua booking</MoreLink>}>
            {data.today.schedule.length === 0 ? (
              <Empty>Belum ada booking untuk hari ini.</Empty>
            ) : (
              <div>
                {data.today.schedule.map((row) => (
                  <div
                    key={row.id}
                    style={{ display: "grid", gridTemplateColumns: "58px minmax(0,1fr) auto", gap: 10, alignItems: "center", padding: "10px 16px", borderTop: `1px solid ${C.border}` }}
                  >
                    <span style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 20, color: C.text }}>{formatClock(row.start_time)}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.courts?.name || "Lapangan"}</span>
                      <span style={{ display: "block", fontSize: 12, color: C.textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.venues?.name || "Venue"}</span>
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                      <span style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 16, color: C.text, whiteSpace: "nowrap" }}>{formatRupiah(row.final_price)}</span>
                      <AdminStatusBadge status={row.status} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Column>

          <Column id="col-merch" title="Merch · produksi" count={activeMerch} footer={<MoreLink href="/merch/admin">Buka konsol Merch</MoreLink>}>
            {!merch.allowed ? (
              <Empty>Kolom ini hanya terlihat oleh admin Merch.</Empty>
            ) : (
              MERCH_STAGES.map((stage) => {
                const items = merch.orders.filter((o) => o.state === stage.key)
                return (
                  <div key={stage.key}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px 4px", fontSize: 12, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      <span>{stage.label}</span>
                      <span>{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                      <div style={{ padding: "2px 16px 8px", fontSize: 13, color: C.textMuted }}>Belum ada</div>
                    ) : (
                      items.map((o) => (
                        <Link
                          key={o.id}
                          href={`/merch/orders/${o.id}`}
                          style={{ display: "block", textDecoration: "none", color: C.text, background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", margin: "0 12px 8px" }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <span style={{ fontSize: 14, fontWeight: 600 }}>{o.invoice || `Pesanan ${o.id.slice(0, 8)}`}</span>
                            <span style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 16, whiteSpace: "nowrap" }}>{formatRupiah(o.total_idr)}</span>
                          </div>
                          <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{o.kind || "Pesanan"}</div>
                        </Link>
                      ))
                    )}
                  </div>
                )
              })
            )}
          </Column>

          <Column id="col-kemitraan" title="Kemitraan dan pendaftaran" count={decisions} footer={<MoreLink href="/admin/venue-applications">Semua pengajuan venue</MoreLink>}>
            <div style={{ padding: "10px 16px 4px", fontSize: 12, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Pengajuan venue</div>
            {data.venueApplications.length === 0 ? (
              <Empty>Tidak ada pengajuan venue yang menunggu.</Empty>
            ) : (
              data.venueApplications.slice(0, 30).map((a) => (
                <Link key={a.id} href="/admin/venue-applications" style={{ display: "block", textDecoration: "none", color: C.text, background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", margin: "0 12px 8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <ClipboardCheck size={15} color={C.primaryLight} aria-hidden />
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{a.venue_name || "Venue baru"}</span>
                  </div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{a.city || "Kota belum diisi"}</div>
                </Link>
              ))
            )}
            <div style={{ padding: "10px 16px 4px", fontSize: 12, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Vendor Merch menunggu verifikasi</div>
            {!merch.allowed ? (
              <Empty>Hanya admin Merch yang bisa melihat ini.</Empty>
            ) : pendingVendors.length === 0 ? (
              <Empty>Tidak ada vendor yang menunggu.</Empty>
            ) : (
              pendingVendors.map((v) => (
                <Link key={v.id} href="/merch/admin" style={{ display: "block", textDecoration: "none", color: C.text, background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", margin: "0 12px 8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Shirt size={15} color={C.primaryLight} aria-hidden />
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{v.name || "Vendor"}</span>
                  </div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{v.city || "Kota belum diisi"}</div>
                </Link>
              ))
            )}
          </Column>
        </div>
      )}
    </div>
  )
}
