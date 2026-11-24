"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Menu,
  X,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Search,
  ShieldCheck,
} from "lucide-react"
import { useJuaraSession } from "./SessionProvider"
import { createClient } from "@/lib/supabase/client"
import type { ReactNode } from "react"

const NAV = [
  { href: "/juara", label: "Ruang Direksi", icon: LayoutDashboard },
  { href: "/juara/vision", label: "Owner Vision", icon: Compass },
  { href: "/juara/playbooks", label: "Playbook", icon: LibraryBig },
]

const TITLES: Record<string, { title: string; sub: string }> = {
  "/juara": { title: "Ruang Direksi", sub: "Keputusan yang perlu perhatian klub" },
  "/juara/vision": { title: "Owner Vision", sub: "Susun arah klub dan generate playbook" },
  "/juara/playbooks": { title: "Playbook", sub: "Arsip keputusan klub Anda" },
}

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useJuaraSession()
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [query, setQuery] = useState("")
  const menuRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const meta = TITLES[pathname] ?? { title: "JUARA", sub: "Ruang kerja klub" }

  useEffect(() => {
    if (drawerOpen) closeRef.current?.focus()
    else if (menuRef.current && document.activeElement?.closest(".ju-drawer")) menuRef.current.focus()
  }, [drawerOpen])

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/juara/login")
    router.refresh()
  }

  const initial = (user?.email ?? "?").slice(0, 1).toUpperCase()

  return (
    <div className="ju-shell">
      <aside className="ju-sidebar" data-collapsed={collapsed}>
        <div className="ju-sidebar-top">
          <div className="ju-brandmark"><span>J</span> {!collapsed && "JUARA"}</div>
          <button type="button" className="ju-rail-toggle" onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Perluas sidebar" : "Padatkan sidebar"}>
            {collapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
          </button>
        </div>
        <nav className="ju-nav" aria-label="Navigasi utama">
          {!collapsed && <div className="ju-nav-label">Workspace</div>}
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="ju-navitem" title={collapsed ? label : undefined}
              data-active={pathname === href}
              aria-current={pathname === href ? "page" : undefined}>
              <Icon aria-hidden="true" />
              {!collapsed && label}
            </Link>
          ))}
        </nav>
        {!collapsed && (
          <div className="ju-sidebar-foot">
            <ShieldCheck size={14} aria-hidden="true" /> Data terlindungi RLS
            <br />Bagian dari Stadione
          </div>
        )}
      </aside>

      <div className="ju-main">
        <header className="ju-topbar">
          <button type="button" ref={menuRef} className="ju-menu-toggle"
            aria-label="Buka navigasi" aria-expanded={drawerOpen} aria-controls="ju-drawer"
            onClick={() => setDrawerOpen(true)}>
            <Menu size={18} aria-hidden="true" />
          </button>
          <div>
            <h1>{meta.title}</h1>
            <div className="ju-topbar-sub">{meta.sub}</div>
          </div>
          <div className="ju-user">
            <label className="ju-search">
              <Search size={14} aria-hidden="true" />
              <span className="ju-sr">Cari di workspace</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari..." />
            </label>
            <span className="ju-badge">Draf</span>
            <span className="ju-avatar" aria-hidden="true">{initial}</span>
            <span>{user?.email ?? "Tidak masuk"}</span>
            <button type="button" className="ju-btn" onClick={logout} aria-label="Keluar">
              <LogOut size={14} aria-hidden="true" /> Keluar
            </button>
          </div>
        </header>
        <div className="ju-context-tabs" role="navigation" aria-label="Tab konteks">
          {NAV.map(({ href, label }) => (
            <Link key={href} href={href} data-active={pathname === href}>{label}</Link>
          ))}
        </div>
        <main className="ju-content">{children}</main>
      </div>

      {drawerOpen && (
        <div className="ju-drawer" id="ju-drawer" role="dialog" aria-modal="true" aria-label="Navigasi workspace">
          <button type="button" className="ju-drawer-backdrop" aria-label="Tutup navigasi"
            onClick={() => setDrawerOpen(false)} />
          <div className="ju-drawer-panel">
            <div className="ju-drawer-head">
              <b>Navigasi</b>
              <button type="button" ref={closeRef} className="ju-btn" aria-label="Tutup dan kembali"
                onClick={() => setDrawerOpen(false)}><X size={16} aria-hidden="true" /> Tutup</button>
            </div>
            <nav className="ju-drawer-nav" aria-label="Navigasi seluler">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} data-active={pathname === href}
                  onClick={() => setDrawerOpen(false)}>
                  <Icon aria-hidden="true" /> {label}
                </Link>
              ))}
            </nav>
            <p className="ju-state-note">Klik Tutup atau latar untuk kembali ke halaman sebelumnya.</p>
          </div>
        </div>
      )}
    </div>
  )
}
