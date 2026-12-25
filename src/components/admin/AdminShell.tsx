"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Megaphone,
  Menu,
  Newspaper,
  Percent,
  Shirt,
  Shield,
  Ticket,
  Users,
  X,
  type LucideIcon,
  LifeBuoy,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { getAdminPageMeta, isAdminNavActive } from "./admin-helpers"

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

interface NavGroup {
  title: string
  items: NavItem[]
}

// Sidebar dikelompokkan menurut pekerjaan harian, bukan menurut tabel database.
const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    title: "Ringkasan",
    items: [{ href: "/admin/dashboard", label: "Beranda", icon: LayoutDashboard }],
  },
  {
    title: "Venue",
    items: [
      { href: "/admin/venue-applications", label: "Mitra", icon: ClipboardCheck },
      { href: "/admin/bookings", label: "Booking", icon: Calendar },
      { href: "/admin/kendala/venue", label: "Kendala & bantuan", icon: LifeBuoy },
      { href: "/admin/customers", label: "Pelanggan", icon: Users },
      { href: "/admin/venue-promos", label: "Promo mitra", icon: Ticket },
      { href: "/admin/academy", label: "Akademi", icon: GraduationCap },
      { href: "/admin/fees", label: "Biaya Platform", icon: Percent },
    ],
  },
  {
    title: "Merch",
    items: [
      { href: "/merch/admin", label: "Konsol Merch", icon: Shirt },
      { href: "/merch/admin/vendor", label: "Vendor", icon: ClipboardCheck },
      { href: "/merch/admin/pesanan", label: "Pesanan & produksi", icon: Calendar },
      { href: "/merch/admin/pelanggan", label: "Pelanggan", icon: Users },
      { href: "/merch/admin/refund", label: "Refund & sengketa", icon: BarChart3 },
      { href: "/admin/kendala/merch", label: "Kendala & bantuan", icon: LifeBuoy },
      { href: "/merch/admin/lainnya", label: "Lainnya", icon: MoreHorizontal },
    ],
  },
  {
    title: "Editorial",
    items: [{ href: "/admin/cms", label: "Editorial", icon: Newspaper }],
  },
  {
    title: "Platform",
    items: [
      { href: "/admin/users", label: "Pengguna", icon: Shield },
      { href: "/admin/cs", label: "Kotak masuk bantuan", icon: LifeBuoy },
      { href: "/admin/reports", label: "Laporan", icon: BarChart3 },
      { href: "/admin/discounts", label: "Promo platform", icon: Ticket },
      { href: "/admin/settings", label: "Pengumuman", icon: Megaphone },
    ],
  },
]

function groupOfPath(pathname: string | null): string | null {
  const hit = ADMIN_NAV_GROUPS.find((g) => g.items.some((item) => isNavItemActive(pathname, item.href)))
  return hit ? hit.title : null
}

function isNavItemActive(pathname: string | null, href: string): boolean {
  if (isAdminNavActive(pathname, href)) return true
  // Halaman Daftar venue termasuk di menu Mitra.
  return href === "/admin/venue-applications" && pathname === "/admin/venues"
}

function NavList({ pathname, onNavigate, compact }: { pathname: string | null; onNavigate?: () => void; compact?: boolean }) {
  // Hanya satu grup yang terbuka: grup tempat halaman aktif berada. Grup lain bisa dibuka lewat judulnya.
  const activeGroup = groupOfPath(pathname)
  const [openTitle, setOpenTitle] = useState<string | null>(activeGroup ?? ADMIN_NAV_GROUPS[0].title)
  const [seenGroup, setSeenGroup] = useState<string | null>(activeGroup)
  if (activeGroup !== seenGroup) {
    // Pindah halaman ke grup lain: buka grup itu (diatur saat render, bukan di effect).
    setSeenGroup(activeGroup)
    if (activeGroup) setOpenTitle(activeGroup)
  }
  return (
    <nav aria-label="Menu admin" style={{ display: "flex", flexDirection: "column", gap: compact ? 8 : 10 }}>
      {ADMIN_NAV_GROUPS.map((group) => {
        const isOpen = openTitle === group.title
        const hasActive = group.items.some((item) => isNavItemActive(pathname, item.href))
        return (
          <div key={group.title} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenTitle(isOpen ? null : group.title)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: hasActive ? C.primaryLight : C.textMuted,
                padding: "4px 12px",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span>{group.title}</span>
              <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
            </button>
            {isOpen && group.items.map((item) => {
              const active = isNavItemActive(pathname, item.href)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    minHeight: 34,
                    padding: "5px 12px",
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: active ? 700 : 500,
                    color: active ? "#FFFFFF" : C.textSec,
                    background: active ? C.primary : "transparent",
                    textDecoration: "none",
                  }}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>
        )
      })}
    </nav>
  )
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const meta = getAdminPageMeta(pathname)

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  return (
    <div style={{ minHeight: "100vh", backgroundColor: C.bg, color: C.text }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          backgroundColor: C.bg,
          borderBottom: `1px solid ${C.border}`,
          padding: "8px 16px",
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
            aria-label="Buka menu admin"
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
          <span className="hidden md:inline" style={{ fontSize: 14, fontWeight: 800, letterSpacing: 1, color: C.primaryLight, whiteSpace: "nowrap" }}>
            STADIONE ADMIN
          </span>
          <div className="md:hidden" style={{ minWidth: 0 }}>
            <h1
              style={{
                fontSize: 17,
                fontWeight: 700,
                color: C.text,
                margin: 0,
                lineHeight: 1.25,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {meta.title}
            </h1>
            <div
              style={{
                fontSize: 12,
                color: C.textMuted,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {meta.subtitle}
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
            fontSize: 13,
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

      <div className="flex">
        <aside
          aria-label="Navigasi admin"
          className="hidden md:block shrink-0"
          style={{
            width: 240,
            borderRight: `1px solid ${C.border}`,
            backgroundColor: C.surface,
            minHeight: "calc(100vh - 60px)",
            padding: "12px 10px",
            position: "sticky",
            top: 60,
            alignSelf: "flex-start",
            height: "calc(100vh - 60px)",
            overflowY: "auto",
          }}
        >
          <NavList pathname={pathname} compact />
        </aside>

        <main id="isi" style={{ flex: 1, minWidth: 0, width: "100%" }}>
          {children}
        </main>
      </div>

      {drawerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Menu navigasi admin">
          <div
            onClick={() => setDrawerOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.65)",
              zIndex: 90,
            }}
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
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.primaryLight, letterSpacing: 1 }}>
                  STADIONE ADMIN
                </div>
                <div style={{ fontSize: 11, color: C.textMuted }}>Panel pengelola</div>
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
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 10 }}>
              <NavList pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
            </div>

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
  )
}
