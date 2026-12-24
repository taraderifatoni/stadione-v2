"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  BarChart3,
  Building2,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Settings,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react"
import { C } from "@/lib/design"
import { buildWorkspaceHref } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface DashboardStats {
  venues: number
  bookings: number
  members: number
  students: number
  venueList: Array<{ id: string; name: string; slug: string }>
}

const EMPTY_STATS: DashboardStats = {
  venues: 0,
  bookings: 0,
  members: 0,
  students: 0,
  venueList: [],
}

const QUICK_ACTIONS: Array<{ icon: LucideIcon; label: string; hint: string; href: string }> = [
  { icon: Building2, label: "Kelola Venue", hint: "Daftar, jadwal, dan harga venue", href: "/admin/venues" },
  { icon: ClipboardCheck, label: "Pengajuan Venue", hint: "Tinjau venue yang baru mendaftar", href: "/admin/venue-applications" },
  { icon: Calendar, label: "Semua Booking", hint: "Pantau seluruh booking lintas venue", href: "/admin/bookings" },
  { icon: BarChart3, label: "Laporan", hint: "Pendapatan dan performa platform", href: "/admin/reports" },
  { icon: Ticket, label: "Diskon", hint: "Kode promo dan potongan harga", href: "/admin/discounts" },
  { icon: Settings, label: "Pengaturan", hint: "Pengaturan dan konfigurasi platform", href: "/admin/settings" },
]

const cardStyle: React.CSSProperties = {
  background: C.surface,
  border: `1px solid ${C.border}`,
  borderRadius: 14,
}

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: C.textMuted,
  margin: 0,
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const router = useRouter()

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}))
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
              : data.error || "Gagal memuat ringkasan platform."
          )
          return
        }
        setStats({
          venues: Number(data.venues || 0),
          bookings: Number(data.bookings || 0),
          members: Number(data.members || 0),
          students: Number(data.students || 0),
          venueList: Array.isArray(data.venueList) ? data.venueList : [],
        })
      })
      .catch(() => setError("Gagal terhubung ke server. Coba muat ulang halaman."))
      .finally(() => setLoading(false))
  }, [router])

  const cards: Array<{ icon: LucideIcon; label: string; value: number }> = [
    { icon: Building2, label: "Total venue", value: stats.venues },
    { icon: Calendar, label: "Total booking", value: stats.bookings },
    { icon: Users, label: "Total member", value: stats.members },
    { icon: GraduationCap, label: "Total murid", value: stats.students },
  ]

  return (
    <div style={{ padding: "20px 24px 32px" }}>
      <div style={{ marginBottom: 20 }}>
        <h2
          className="font-display"
          style={{ fontSize: 28, lineHeight: 1.1, color: C.text, margin: 0, letterSpacing: "0.02em" }}
        >
          Ringkasan Platform
        </h2>
        <p style={{ fontSize: 14, color: C.textMuted, margin: "4px 0 0" }}>
          Gambaran venue, booking, dan member Stadione hari ini.
        </p>
      </div>

      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat ringkasan admin…" count={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4" style={{ gap: 12 }}>
            {cards.map((c) => (
              <div key={c.label} style={{ ...cardStyle, padding: "16px 18px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                  <span style={{ fontSize: 13, color: C.textSec, fontWeight: 500 }}>{c.label}</span>
                  <c.icon size={16} color={C.primaryLight} aria-hidden />
                </div>
                <div className="font-display" style={{ fontSize: 34, lineHeight: 1, color: C.text }}>
                  {c.value.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px]" style={{ gap: 24, marginTop: 28, alignItems: "start" }}>
            <section aria-labelledby="venue-aktif">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <h3 id="venue-aktif" style={sectionTitleStyle}>
                  Venue aktif{stats.venueList.length > 0 ? ` (${stats.venueList.length})` : ""}
                </h3>
                <Link href="/admin/venues" style={{ fontSize: 13, fontWeight: 600, color: C.primaryLight, textDecoration: "none" }}>
                  Lihat semua
                </Link>
              </div>

              {stats.venueList.length === 0 ? (
                <AdminEmptyState
                  icon={Building2}
                  title="Belum ada venue aktif"
                  description="Venue yang sudah disetujui akan muncul di sini supaya bisa langsung dikelola."
                  actionLabel="Lihat daftar venue"
                  actionHref="/admin/venues"
                />
              ) : (
                <div style={{ ...cardStyle, overflow: "hidden" }}>
                  {stats.venueList.map((v, i) => (
                    <Link
                      key={v.id}
                      href={buildWorkspaceHref(v.slug)}
                      style={{
                        textDecoration: "none",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        minHeight: 56,
                        padding: "0 16px",
                        borderTop: i === 0 ? "none" : `1px solid ${C.border}`,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                        <span
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: `${C.primary}22`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Building2 size={16} color={C.primaryLight} />
                        </span>
                        <span
                          style={{
                            fontSize: 15,
                            fontWeight: 600,
                            color: C.text,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {v.name}
                        </span>
                      </div>
                      <ChevronRight size={18} color={C.textMuted} style={{ flexShrink: 0 }} />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="akses-cepat" style={{ marginTop: 0 }}>
              <h3 id="akses-cepat" style={{ ...sectionTitleStyle, marginBottom: 12 }}>
                Akses cepat
              </h3>
              <div style={{ ...cardStyle, overflow: "hidden" }}>
                {QUICK_ACTIONS.map((a, i) => (
                  <Link
                    key={a.href}
                    href={a.href}
                    style={{
                      textDecoration: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      minHeight: 60,
                      padding: "10px 14px",
                      borderTop: i === 0 ? "none" : `1px solid ${C.border}`,
                    }}
                  >
                    <a.icon size={18} color={C.primaryLight} style={{ flexShrink: 0 }} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: C.text }}>{a.label}</span>
                      <span style={{ display: "block", fontSize: 12, color: C.textMuted, marginTop: 2 }}>{a.hint}</span>
                    </span>
                    <ChevronRight size={16} color={C.textMuted} style={{ flexShrink: 0 }} />
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
