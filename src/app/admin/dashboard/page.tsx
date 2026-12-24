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

  const cards = [
    { icon: Building2, label: "Total venue", value: stats.venues },
    { icon: Calendar, label: "Total booking", value: stats.bookings },
    { icon: Users, label: "Total member", value: stats.members },
    { icon: GraduationCap, label: "Total murid", value: stats.students },
  ]

  const actions = [
    { icon: Building2, label: "Kelola Venue", href: "/admin/venues" },
    { icon: ClipboardCheck, label: "Pengajuan Venue", href: "/admin/venue-applications" },
    { icon: Calendar, label: "Semua Booking", href: "/admin/bookings" },
    { icon: BarChart3, label: "Laporan", href: "/admin/reports" },
    { icon: Ticket, label: "Diskon", href: "/admin/discounts" },
    { icon: Settings, label: "Pengaturan", href: "/admin/settings" },
  ]

  return (
    <div style={{ padding: 16 }}>
      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat ringkasan admin…" count={3} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 20 }}>
            {cards.map((c, i) => (
              <div
                key={i}
                style={{
                  background: C.surface,
                  borderRadius: 14,
                  padding: 14,
                  border: `1px solid ${C.border}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: `${C.primary}18`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <c.icon size={14} color={C.primaryLight} />
                  </div>
                  <span style={{ fontSize: 12, color: C.textMuted }}>{c.label}</span>
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: C.text }}>
                  {c.value.toLocaleString("id-ID")}
                </div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Akses Cepat</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginBottom: 20 }}>
            {actions.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                style={{
                  textDecoration: "none",
                  background: C.surface,
                  borderRadius: 14,
                  padding: "14px 12px",
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  minHeight: 72,
                  textAlign: "center",
                }}
              >
                <a.icon size={20} color={C.primaryLight} />
                <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{a.label}</span>
              </Link>
            ))}
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Venue Aktif</div>
          {stats.venueList.length === 0 ? (
            <AdminEmptyState
              icon={Building2}
              title="Belum ada venue aktif"
              description="Venue yang sudah disetujui akan muncul di sini supaya bisa langsung dikelola."
              actionLabel="Lihat daftar venue"
              actionHref="/admin/venues"
            />
          ) : (
            stats.venueList.map((v) => (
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
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  minHeight: 52,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <Building2 size={18} color={C.primaryLight} style={{ flexShrink: 0 }} />
                  <span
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
                  </span>
                </div>
                <ChevronRight size={18} color={C.textMuted} style={{ flexShrink: 0 }} />
              </Link>
            ))
          )}
        </>
      )}
    </div>
  )
}
