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
  LineChart,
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
  { href: "/juara/projection", label: "Proyeksi Bulanan", icon: LineChart },
]

const TITLES: Record<string, { title: string; sub: string }> = {
  "/juara": { title: "Ruang Direksi", sub: "Keputusan yang perlu perhatian klub" },
  "/juara/vision": { title: "Owner Vision", sub: "Susun arah klub dan generate playbook" },
  "/juara/playbooks": { title: "Playbook", sub: "Arsip keputusan klub Anda" },
  "/juara/projection": { title: "Proyeksi Bulanan", sub: "Pratinjau arus kas, pengakuan, dan SCR (W08)" },
  "/juara/review/shell": { title: "Ruang Direksi — review", sub: "Klub contoh · Musim 2026/27 · data sintetis" },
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

  const shellRef = useRef<HTMLDivElement>(null)

  function closeDrawer() {
    setDrawerOpen(false)
    // Deterministic restore to the trigger that opened it.
    requestAnimationFrame(() => menuRef.current?.focus())
  }

  useEffect(() => {
    if (!drawerOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const bg = shellRef.current?.querySelectorAll<HTMLElement>(".ju-sidebar, .ju-main")
    bg?.forEach((el) => el.setAttribute("inert", ""))
    closeRef.current?.focus()

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); closeDrawer(); return }
      if (e.key !== "Tab") return
      const focusables = Array.from(
        document.querySelectorAll<HTMLElement>(".ju-drawer button, .ju-drawer a[href]")
      ).filter((el) => !el.hasAttribute("disabled"))
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = previousOverflow
      bg?.forEach((el) => el.removeAttribute("inert"))
    }
  }, [drawerOpen])

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/juara/login")
    router.refresh()
  }

  const initial = (user?.email ?? "?").slice(0, 1).toUpperCase()

  return (
    <div className="ju-shell" ref={shellRef}>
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
            onClick={closeDrawer} />
          <div className="ju-drawer-panel">
            <div className="ju-drawer-head">
              <b>Navigasi</b>
              <button type="button" ref={closeRef} className="ju-btn" aria-label="Tutup dan kembali"
                onClick={closeDrawer}><X size={16} aria-hidden="true" /> Tutup</button>
            </div>
            <nav className="ju-drawer-nav" aria-label="Navigasi seluler">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} data-active={pathname === href}
                  onClick={closeDrawer}>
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
