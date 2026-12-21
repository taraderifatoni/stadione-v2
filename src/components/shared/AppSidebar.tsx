"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { LogOut, LogIn } from "lucide-react"
import { C, S, ACCENTS } from "@/lib/design"
import { APP_NAV, isNavActive } from "./nav"
import type { User as SupaUser } from "@supabase/supabase-js"

export function AppSidebar({
  accent = ACCENTS.public.accent,
  brandBg = ACCENTS.public.strong,
  brandInk = ACCENTS.public.ink,
  loginHref = "/login",
}: {
  accent?: string
  brandBg?: string
  brandInk?: string
  loginHref?: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<SupaUser | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setUser(data.user))
  }, [])

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push(loginHref)
    router.refresh()
  }

  return (
    <aside
      aria-label="Navigasi utama"
      className="hidden md:flex sticky top-0 h-screen w-56 shrink-0 flex-col border-r"
      style={{ background: S.surface, borderColor: S.border }}
    >
      <Link href="/" className="flex items-center gap-2.5 px-5 py-4" style={{ borderBottom: `1px solid ${S.border}` }} aria-label="Stadione beranda">
        <span style={{ width: 32, height: 32, borderRadius: 10, background: brandBg, color: brandInk, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 15, letterSpacing: 0, flexShrink: 0 }}>S</span>
        <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: "0.12em", color: S.text }}>STADIONE</span>
      </Link>

      <nav className="flex-1 overflow-y-auto py-3">
        {APP_NAV.map((item) => {
          const active = isNavActive(pathname, item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-3 px-5 py-2.5"
              style={{
                color: active ? accent : S.textSec,
                background: active ? `${accent}14` : "transparent",
                fontWeight: active ? 700 : 500,
                fontSize: 14,
                borderLeft: `2px solid ${active ? accent : "transparent"}`,
              }}
            >
              <Icon size={18} color={active ? accent : S.textMuted} />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="px-5 py-4" style={{ borderTop: `1px solid ${S.border}` }}>
        {user ? (
          <>
            <div style={{ fontSize: 12, color: S.text, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user.user_metadata?.name || user.email}
            </div>
            <div style={{ fontSize: 11, color: S.textMuted, marginBottom: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user.email}
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-2"
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.danger, fontSize: 13, fontWeight: 600 }}
            >
              <LogOut size={15} /> Keluar
            </button>
          </>
        ) : (
          <Link href={loginHref} className="flex items-center gap-2" style={{ color: accent, fontSize: 13, fontWeight: 700 }}>
            <LogIn size={15} /> Masuk
          </Link>
        )}
      </div>
    </aside>
  )
}
