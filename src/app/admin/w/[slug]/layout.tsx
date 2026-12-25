"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { useParams, usePathname } from "next/navigation"
import Link from "next/link"
import {
  BarChart3,
  Building2,
  Calendar,
  ChevronLeft,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Menu,
  Settings,
  UserCog,
  Users,
  X,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import {
  buildWorkspaceHref,
  formatRoleLabel,
  isWorkspaceNavActive,
} from "@/components/admin/admin-helpers"
import {
  ADMIN_PRIMARY_BTN_STYLE,
  AdminEmptyState,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

export interface WorkspaceVenue {
  id: string
  name: string
  slug: string
  city?: string | null
  status?: string | null
}

interface VenueContext {
  venue: WorkspaceVenue
  role: string
}
const Ctx = createContext<VenueContext | null>(null)
export const useVenue = () => useContext(Ctx)

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { slug } = useParams<{ slug: string }>()
  const pathname = usePathname()
  const [venue, setVenue] = useState<WorkspaceVenue | null>(null)
  const [role, setRole] = useState("")
  const [loading, setLoading] = useState(true)
  const [platformAdmin, setPlatformAdmin] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const { data: v } = await supabase.from("venues").select("*").eq("slug", slug).single()
      if (!v) {
        setLoading(false)
        return
      }
      setVenue(v as WorkspaceVenue)

      // Check auth via server API (works cross-subdomain because cookies sent on fetch)
      try {
        const sessionRes = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "get" }),
          credentials: "include",
        })
        if (sessionRes.ok) {
          const { user } = await sessionRes.json()
          if (user?.id) {
            const res = await fetch("/api/admin/check-role", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ venueId: v.id, userId: user.id }),
            })
            const { role: r, isPlatformAdmin: pa } = await res.json()
            if (r) setRole(r)
            if (pa) setPlatformAdmin(true)
          }
        }
      } catch {
        // Fallback to client-side auth
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const res = await fetch("/api/admin/check-role", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ venueId: v.id, userId: user.id }),
          })
          const { role: r, isPlatformAdmin: pa } = await res.json()
          if (r) setRole(r)
          if (pa) setPlatformAdmin(true)
        }
      }
      setLoading(false)
    })()
  }, [slug])

  if (loading) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", padding: 16, maxWidth: 640, margin: "0 auto" }}>
        <AdminLoadingState label="Memuat ruang kerja venue…" count={3} />
      </div>
    )
  }

  if (!venue) {
    return (
      <div
        style={{
          background: C.bg,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <div style={{ width: "100%", maxWidth: 420 }}>
          <AdminEmptyState
            icon={Building2}
            title="Venue tidak ditemukan"
            description="Tautan venue tidak tersedia atau sudah tidak aktif. Pilih venue lain dari daftar."
            actionLabel="Kembali ke daftar venue"
            actionHref="/admin/venues"
          />
        </div>
      </div>
    )
  }

  if (!role && !platformAdmin) {
    return (
      <div
        style={{
          background: C.bg,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <div
          style={{
            textAlign: "center",
            padding: "32px 20px",
            background: C.surface,
            borderRadius: 16,
            border: `1px solid ${C.border}`,
            maxWidth: 400,
            width: "100%",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: `${C.primary}22`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 14px",
            }}
          >
            <Lock size={28} color={C.primaryLight} />
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, color: C.text }}>Akses ditolak</div>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 6, marginBottom: 18, lineHeight: 1.5 }}>
            Akun Anda belum terdaftar sebagai pengelola venue ini.
          </div>
          <Link href="/admin/venues" style={ADMIN_PRIMARY_BTN_STYLE}>
            Kembali ke daftar venue
          </Link>
        </div>
      </div>
    )
  }

  const navItems = [
    { icon: LayoutDashboard, label: "Ringkasan", section: undefined, href: buildWorkspaceHref(slug) },
    { icon: Calendar, label: "Booking", section: "bookings", href: buildWorkspaceHref(slug, "bookings") },
    { icon: Building2, label: "Lapangan", section: "courts", href: buildWorkspaceHref(slug, "courts") },
    { icon: Users, label: "Member", section: "members", href: buildWorkspaceHref(slug, "members") },
    { icon: LifeBuoy, label: "Bantuan", section: "bantuan", href: buildWorkspaceHref(slug, "bantuan") },
    { icon: UserCog, label: "Staf", section: "staff", href: buildWorkspaceHref(slug, "staff") },
    { icon: GraduationCap, label: "Akademi", section: "academy", href: buildWorkspaceHref(slug, "academy") },
    { icon: BarChart3, label: "Laporan", section: "reports", href: buildWorkspaceHref(slug, "reports") },
    { icon: Settings, label: "Pengaturan", section: "settings", href: buildWorkspaceHref(slug, "settings") },
  ]

  const roleLabel = formatRoleLabel(role, platformAdmin)

  return (
    <Ctx.Provider value={{ venue, role }}>
      <div style={{ background: C.bg, minHeight: "100vh", color: C.text }}>
        <header
          style={{
            position: "sticky",
            top: 0,
            zIndex: 40,
            background: C.bg,
            borderBottom: `1px solid ${C.border}`,
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            minHeight: 60,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <button
              type="button"
              className="flex md:hidden"
              aria-label="Buka menu venue"
              onClick={() => setDrawerOpen(true)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                border: `1px solid ${C.border}`,
                background: C.surface,
                color: C.text,
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <Menu size={20} />
            </button>
            <Link
              href="/admin/venues"
              aria-label="Kembali ke daftar venue"
              className="hidden md:inline-flex"
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                border: `1px solid ${C.border}`,
                background: C.surface,
                color: C.text,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                textDecoration: "none",
              }}
            >
              <ChevronLeft size={20} />
            </Link>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: C.text,
                  margin: 0,
                  lineHeight: 1.25,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {venue.name}
              </h1>
              <div
                style={{
                  fontSize: 11,
                  color: C.textMuted,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {roleLabel}
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Keluar dari akun"
            onClick={handleLogout}
            style={{
              minWidth: 44,
              minHeight: 44,
              padding: "0 12px",
              borderRadius: 10,
              border: `1px solid ${C.border}`,
              background: C.surface,
              color: C.textSec,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </header>

        <nav
          aria-label="Menu cepat ruang kerja venue"
          className="flex md:hidden"
          style={{
            overflowX: "auto",
            gap: 6,
            padding: "8px 12px",
            borderBottom: `1px solid ${C.border}`,
            background: C.surface,
            WebkitOverflowScrolling: "touch",
          }}
        >
          {navItems.map((item) => {
            const active = isWorkspaceNavActive(pathname, slug, item.section)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 44,
                  padding: "0 12px",
                  borderRadius: 10,
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  color: active ? "#FFFFFF" : C.textSec,
                  background: active ? C.primary : C.elevated,
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="flex">
          <aside
            aria-label="Navigasi ruang kerja venue"
            className="hidden md:flex shrink-0 flex-col"
            style={{
              width: 224,
              borderRight: `1px solid ${C.border}`,
              background: C.surface,
              minHeight: "calc(100vh - 60px)",
            }}
          >
            <nav style={{ padding: "12px 10px", display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
              {navItems.map((item) => {
                const active = isWorkspaceNavActive(pathname, slug, item.section)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minHeight: 44,
                      padding: "8px 12px",
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: active ? 700 : 500,
                      color: active ? "#FFFFFF" : C.textSec,
                      background: active ? C.primary : "transparent",
                      textDecoration: "none",
                    }}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </nav>
            <div style={{ padding: 10, borderTop: `1px solid ${C.border}` }}>
              <button
                type="button"
                onClick={handleLogout}
                style={{
                  width: "100%",
                  minHeight: 44,
                  padding: "8px 12px",
                  borderRadius: 10,
                  border: `1px solid ${C.border}`,
                  background: "transparent",
                  color: "#FCA5A5",
                  fontSize: 13,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  cursor: "pointer",
                }}
              >
                <LogOut size={16} />
                Keluar
              </button>
            </div>
          </aside>

          <main id="isi" style={{ flex: 1, minWidth: 0, maxWidth: 960, width: "100%", margin: "0 auto" }}>
            {children}
          </main>
        </div>

        {drawerOpen && (
          <div role="dialog" aria-modal="true" aria-label="Menu navigasi venue">
            <div
              onClick={() => setDrawerOpen(false)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 90 }}
            />
            <div
              style={{
                position: "fixed",
                left: 0,
                top: 0,
                bottom: 0,
                width: "min(290px, 84vw)",
                background: C.surface,
                borderRight: `1px solid ${C.border}`,
                zIndex: 91,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  padding: "10px 12px",
                  borderBottom: `1px solid ${C.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: C.text,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {venue.name}
                  </div>
                  <div style={{ fontSize: 11, color: C.textMuted }}>{roleLabel}</div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup menu"
                  onClick={() => setDrawerOpen(false)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    border: `1px solid ${C.border}`,
                    background: "transparent",
                    color: C.text,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              <nav style={{ flex: 1, overflowY: "auto", padding: 10 }}>
                {navItems.map((item) => {
                  const active = isWorkspaceNavActive(pathname, slug, item.section)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setDrawerOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        minHeight: 44,
                        padding: "10px 12px",
                        borderRadius: 10,
                        marginBottom: 4,
                        fontSize: 14,
                        fontWeight: active ? 700 : 500,
                        color: active ? "#FFFFFF" : C.textSec,
                        background: active ? C.primary : "transparent",
                        textDecoration: "none",
                      }}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                    </Link>
                  )
                })}

                <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
                  <Link
                    href="/admin/venues"
                    onClick={() => setDrawerOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      minHeight: 44,
                      padding: "10px 12px",
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 500,
                      color: C.textSec,
                      textDecoration: "none",
                    }}
                  >
                    <ChevronLeft size={18} />
                    <span>Daftar semua venue</span>
                  </Link>
                </div>
              </nav>

              <div style={{ padding: 12, borderTop: `1px solid ${C.border}` }}>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    width: "100%",
                    minHeight: 44,
                    borderRadius: 10,
                    border: `1px solid ${C.border}`,
                    background: "transparent",
                    color: "#FCA5A5",
                    fontSize: 14,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: "pointer",
                  }}
                >
                  <LogOut size={16} />
                  Keluar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Ctx.Provider>
  )
}
