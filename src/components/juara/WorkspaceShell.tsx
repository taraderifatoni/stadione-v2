"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  LayoutDashboard,
  LibraryBig,
  LineChart,
  Users,
  LogOut,
  ShieldCheck,
} from "lucide-react"
import { useJuaraSession } from "./SessionProvider"
import { createClient } from "@/lib/supabase/client"
import type { ReactNode } from "react"

const NAV = [
  { href: "/juara", label: "Ruang Direksi", shortLabel: "Direksi", icon: LayoutDashboard },
  { href: "/juara/vision", label: "Visi Klub", shortLabel: "Visi", icon: Compass },
  { href: "/juara/playbooks", label: "Playbook", shortLabel: "Playbook", icon: LibraryBig },
  { href: "/juara/projection", label: "Proyeksi Bulanan", shortLabel: "Proyeksi", icon: LineChart },
  { href: "/juara/team", label: "Tim Klub", shortLabel: "Tim", icon: Users },
]

const TITLES: Record<string, { title: string; sub: string }> = {
  "/juara": { title: "Ruang Direksi", sub: "Ringkasan arah dan keputusan penting klub" },
  "/juara/vision": { title: "Visi Klub", sub: "Susun target, gaya bermain, dan rencana skuad" },
  "/juara/playbooks": { title: "Playbook", sub: "Arsip rencana resmi klub Anda" },
  "/juara/projection": { title: "Proyeksi Bulanan", sub: "Simulasi arus kas dan rasio biaya skuad klub" },
  "/juara/team": { title: "Tim Klub", sub: "Undang pengurus dan atur peran di klub Anda" },
  "/juara/squad": { title: "Skuad Klub", sub: "Susunan pemain dan kedalaman posisi klub" },
  "/juara/squad/import": { title: "Impor Skuad", sub: "Periksa dan simpan daftar pemain klub" },
  "/juara/review/shell": { title: "Ruang Direksi", sub: "Klub contoh · Musim 2026/27" },
}

function JuaraSymbol({ size = 22 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 364 235"
      width={Math.round((size * 364) / 235)}
      height={size}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M87 63L132 5Q136 0 143 0H364L322 58Q318 63 311 63Z M0 235L34 177Q45 159 73 159H150Q173 159 183 138L206 90Q208 84 215 84H307C292 183 243 235 164 235Z" />
    </svg>
  )
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/juara") return pathname === "/juara" || pathname === "/juara/review/shell"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useJuaraSession()
  const [collapsed, setCollapsed] = useState(false)
  const meta = TITLES[pathname] ?? { title: "Stadione JUARA", sub: "Ruang kerja klub" }

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/juara/login")
    router.refresh()
  }

  const initial = (user?.email ?? "?").slice(0, 1).toUpperCase()

  return (
    <div className="ju-shell" data-no-app-nav>
      <aside className="ju-sidebar" data-collapsed={collapsed} aria-label="Navigasi desktop">
        <div className="ju-sidebar-top">
          <Link href="/juara" className="ju-brandmark" aria-label="Stadione JUARA">
            <span className="ju-brandmark-icon">
              <JuaraSymbol size={16} />
            </span>
            {!collapsed && (
              <span className="ju-brandmark-copy">
                <strong className="ju-brandmark-word">JUARA</strong>
                <small className="ju-brandmark-by">by Stadione</small>
              </span>
            )}
          </Link>
          <button
            type="button"
            className="ju-rail-toggle"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Perluas navigasi" : "Padatkan navigasi"}
          >
            {collapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
          </button>
        </div>

        <nav className="ju-nav" aria-label="Navigasi utama">
          {!collapsed && <div className="ju-nav-label">Menu Klub</div>}
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isRouteActive(pathname, href)
            return (
              <Link
                key={href}
                href={href}
                className="ju-navitem"
                title={collapsed ? label : undefined}
                data-active={active}
                aria-current={active ? "page" : undefined}
              >
                <Icon aria-hidden="true" />
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}
        </nav>

        {!collapsed && (
          <div className="ju-sidebar-foot">
            <span className="ju-sidebar-foot-row">
              <ShieldCheck size={14} aria-hidden="true" /> Privasi data klub terjaga
            </span>
            <span>Bagian dari Stadione</span>
          </div>
        )}
      </aside>

      <div className="ju-main">
        <header className="ju-topbar">
          <div className="ju-topbar-lead">
            <Link href="/juara" className="ju-mobile-brand" aria-label="Stadione JUARA">
              <JuaraSymbol size={18} />
            </Link>
            <div className="ju-topbar-titles">
              <h1>{meta.title}</h1>
              <div className="ju-topbar-sub">{meta.sub}</div>
            </div>
          </div>

          <div className="ju-user">
            <span className="ju-avatar" aria-hidden="true">{initial}</span>
            <span className="ju-user-email">{user?.email ?? "Tamu"}</span>
            <button type="button" className="ju-btn ju-logout-btn" onClick={logout} aria-label="Keluar">
              <LogOut size={15} aria-hidden="true" />
              <span className="ju-logout-text">Keluar</span>
            </button>
          </div>
        </header>

        <main id="isi" className="ju-content">{children}</main>
      </div>

      <nav className="ju-bottom-nav app-bottom-nav" aria-label="Navigasi bawah">
        {NAV.map(({ href, shortLabel, icon: Icon }) => {
          const active = isRouteActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              className="ju-bottom-tab app-tab"
              data-active={active}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 1.75} aria-hidden="true" />
              <span>{shortLabel}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
