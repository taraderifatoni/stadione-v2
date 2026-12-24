"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Building2, Calendar, ChevronRight, ClipboardCheck, GraduationCap, Users, Wallet, type LucideIcon } from "lucide-react"
import { C } from "@/lib/design"
import { buildWorkspaceHref, formatRupiah, formatShortTime } from "@/components/admin/admin-helpers"
import { AdminEmptyState, AdminErrorBanner, AdminLoadingState, AdminStatusBadge } from "@/components/admin/AdminUI"

interface ScheduleRow {
  id: string
  status?: string | null
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  courts?: { name?: string | null } | null
  venues?: { name?: string | null } | null
}

interface DashboardData {
  venues: number
  bookings: number
  members: number
  students: number
  venueList: Array<{ id: string; name: string; slug: string }>
  today: { date: string; bookings: number; revenue: number; schedule: ScheduleRow[] }
  needsAction: { pendingBookings: number; pendingVenueApplications: number }
}

const EMPTY: DashboardData = {
  venues: 0,
  bookings: 0,
  members: 0,
  students: 0,
  venueList: [],
  today: { date: "", bookings: 0, revenue: 0, schedule: [] },
  needsAction: { pendingBookings: 0, pendingVenueApplications: 0 },
}

// Angka utama memakai Barlow Condensed ExtraBold (skor, harga, jadwal), sesuai panduan brand.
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

function StatTile({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div style={{ ...panel, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ fontSize: 13, color: C.textSec, fontWeight: 600 }}>{label}</span>
        <Icon size={16} color={C.primaryLight} aria-hidden />
      </div>
      <div style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 36, lineHeight: 1, color: C.text }}>{value}</div>
      {hint && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 6 }}>{hint}</div>}
    </div>
  )
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const router = useRouter()

  useEffect(() => {
    fetch("/api/admin/dashboard")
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
              ? "Ringkasan platform hanya dapat diakses oleh admin platform. Pilih venue Anda di daftar venue."
              : body.error || "Gagal memuat ringkasan platform."
          )
          return
        }
        setData({
          venues: Number(body.venues || 0),
          bookings: Number(body.bookings || 0),
          members: Number(body.members || 0),
          students: Number(body.students || 0),
          venueList: Array.isArray(body.venueList) ? body.venueList : [],
          today: {
            date: body.today?.date || "",
            bookings: Number(body.today?.bookings || 0),
            revenue: Number(body.today?.revenue || 0),
            schedule: Array.isArray(body.today?.schedule) ? body.today.schedule : [],
          },
          needsAction: {
            pendingBookings: Number(body.needsAction?.pendingBookings || 0),
            pendingVenueApplications: Number(body.needsAction?.pendingVenueApplications || 0),
          },
        })
      })
      .catch(() => setError("Gagal terhubung ke server. Coba muat ulang halaman."))
      .finally(() => setLoading(false))
  }, [router])

  const needCount = data.needsAction.pendingBookings + data.needsAction.pendingVenueApplications
  const dateLabel = data.today.date
    ? new Date(`${data.today.date}T12:00:00+07:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
    : ""

  return (
    <div style={{ padding: "20px 28px 40px" }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2, color: C.text, margin: 0 }}>Hari ini</h2>
          <p style={{ fontSize: 14, color: C.textMuted, margin: "4px 0 0" }}>{dateLabel || "Ringkasan operasional Stadione"}</p>
        </div>
        <Link
          href="/admin/tindakan"
          style={{
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            minHeight: 44,
            padding: "0 16px",
            borderRadius: 10,
            background: needCount > 0 ? C.primary : C.elevated,
            color: "#FFFFFF",
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          Perlu ditindak{needCount > 0 ? ` (${needCount})` : ""}
          <ChevronRight size={16} />
        </Link>
      </div>

      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat ringkasan admin…" count={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4" style={{ gap: 12 }}>
            <StatTile icon={Calendar} label="Booking hari ini" value={data.today.bookings.toLocaleString("id-ID")} />
            <StatTile icon={Wallet} label="Pendapatan hari ini" value={formatRupiah(data.today.revenue)} hint="Booking lunas dan selesai" />
            <StatTile
              icon={ClipboardCheck}
              label="Menunggu keputusan"
              value={needCount.toLocaleString("id-ID")}
              hint={`${data.needsAction.pendingBookings} booking, ${data.needsAction.pendingVenueApplications} pengajuan venue`}
            />
            <StatTile icon={Building2} label="Venue aktif" value={data.venueList.length.toLocaleString("id-ID")} hint={`${data.venues.toLocaleString("id-ID")} venue terdaftar`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]" style={{ gap: 20, marginTop: 24, alignItems: "start" }}>
            <section aria-labelledby="jadwal-hari-ini">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <h3 id="jadwal-hari-ini" style={eyebrow}>Jadwal hari ini</h3>
                <Link href="/admin/bookings" style={{ fontSize: 13, fontWeight: 600, color: C.primaryLight, textDecoration: "none" }}>
                  Semua booking
                </Link>
              </div>
              {data.today.schedule.length === 0 ? (
                <AdminEmptyState icon={Calendar} title="Belum ada booking hari ini" description="Booking untuk tanggal hari ini akan muncul di sini, diurutkan menurut jam mulai." actionLabel="Lihat semua booking" actionHref="/admin/bookings" />
              ) : (
                <div style={{ ...panel, overflow: "hidden" }}>
                  {data.today.schedule.map((row, i) => (
                    <div
                      key={row.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "96px minmax(0,1fr) auto",
                        alignItems: "center",
                        gap: 14,
                        minHeight: 60,
                        padding: "10px 16px",
                        borderTop: i === 0 ? "none" : `1px solid ${C.border}`,
                      }}
                    >
                      <div style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 20, color: C.text }}>
                        {formatShortTime(row.start_time)}
                        <span style={{ fontSize: 13, color: C.textMuted, fontWeight: 600 }}> – {formatShortTime(row.end_time)}</span>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {row.courts?.name || "Lapangan"}
                        </div>
                        <div style={{ fontSize: 12, color: C.textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {row.venues?.name || "Venue"} · {formatRupiah(row.final_price)}
                        </div>
                      </div>
                      <AdminStatusBadge status={row.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="venue-aktif" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <div>
                <h3 id="venue-aktif" style={{ ...eyebrow, marginBottom: 10 }}>Venue aktif</h3>
                {data.venueList.length === 0 ? (
                  <AdminEmptyState icon={Building2} title="Belum ada venue aktif" description="Venue yang sudah disetujui akan muncul di sini." actionLabel="Lihat daftar venue" actionHref="/admin/venues" />
                ) : (
                  <div style={{ ...panel, overflow: "hidden" }}>
                    {data.venueList.map((v, i) => (
                      <Link
                        key={v.id}
                        href={buildWorkspaceHref(v.slug)}
                        style={{ textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 52, padding: "0 14px", borderTop: i === 0 ? "none" : `1px solid ${C.border}` }}
                      >
                        <span style={{ fontSize: 14, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</span>
                        <ChevronRight size={16} color={C.textMuted} style={{ flexShrink: 0 }} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 style={{ ...eyebrow, marginBottom: 10 }}>Total sepanjang waktu</h3>
                <div style={{ ...panel, padding: "6px 14px" }}>
                  {[
                    { icon: Users, label: "Member", value: data.members },
                    { icon: GraduationCap, label: "Murid Akademi", value: data.students },
                    { icon: Calendar, label: "Booking", value: data.bookings },
                  ].map((row, i) => (
                    <div key={row.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 44, borderTop: i === 0 ? "none" : `1px solid ${C.border}` }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.textSec }}>
                        <row.icon size={15} color={C.textMuted} aria-hidden />
                        {row.label}
                      </span>
                      <span style={{ fontFamily: NUMBER_FONT, fontWeight: 800, fontSize: 20, color: C.text }}>{row.value.toLocaleString("id-ID")}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
