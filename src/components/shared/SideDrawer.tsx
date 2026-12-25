"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { C, S } from "@/lib/design"
import { LogOut, Building2 } from "lucide-react"
import { APP_NAV, isNavActive } from "./nav"
import type { User as SupaUser } from "@supabase/supabase-js"

interface SideDrawerProps {
  open: boolean
  onClose: () => void
  user: SupaUser | null
  pathname: string
  accent?: string
}

type VenueRoleRow = {
  role: string
  venues: { id: string; name: string; slug: string } | null
}

type Venue = { id: string; name: string; slug: string; role: string }

export function SideDrawer({ open, onClose, user, pathname, accent = C.primaryLight }: SideDrawerProps) {
  const router = useRouter()
  const supabase = createClient()
  const [venues, setVenues] = useState<Venue[]>([])

  useEffect(() => {
    if (!open || !user) return
    supabase.from("venue_roles").select("role, venues(id, name, slug)").eq("user_id", user.id).then(({ data }) => {
      const rows = (data || []) as unknown as VenueRoleRow[]
      setVenues(rows.filter((r) => r.venues).map((r) => ({ ...r.venues!, role: r.role })))
    })
  }, [open, user, supabase])

  async function handleSignOut() {
    await supabase.auth.signOut(); onClose(); router.push("/login"); router.refresh()
  }

  if (!open) return null

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: "0 0 var(--app-nav-h, 0px) 0", background: "rgba(0,0,0,0.5)", zIndex: 100 }} />
      <div style={{ position: "fixed", left: 0, top: 0, bottom: "var(--app-nav-h, 0px)", width: 280, background: S.surface, zIndex: 101, display: "flex", flexDirection: "column", borderRight: `1px solid ${S.border}` }}>
        <div style={{ padding: "16px", borderBottom: `1px solid ${S.border}` }}>
          <span style={{ fontSize: 18, fontWeight: 800, color: accent, letterSpacing: 2 }}>STADIONE</span>
        </div>

        {user && (
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${S.border}44` }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: S.text }}>{user.user_metadata?.name || user.email}</div>
            <div style={{ fontSize: 11, color: S.textMuted }}>{user.email}</div>
          </div>
        )}

        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {APP_NAV.map(item => {
            const active = isNavActive(pathname, item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onClose}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 16px", fontSize: 14, color: active ? accent : S.textSec, cursor: "pointer", fontWeight: active ? 600 : 400, background: active ? `${accent}14` : "transparent" }}
              >
                <Icon size={18} color={active ? accent : S.textMuted} />
                {item.label}
              </Link>
            )
          })}

          {/* Venue switcher - admin venues */}
          {venues.length > 0 && (
            <div style={{ marginTop: 8, borderTop: `1px solid ${S.border}44`, paddingTop: 8 }}>
              <div style={{ padding: "4px 16px 8px", fontSize: 11, color: S.textMuted, fontWeight: 600, letterSpacing: 0.5 }}>VENUE SAYA</div>
              {venues.map((v) => (
                <Link key={v.id} href={`/admin/w/${v.slug}`} onClick={onClose}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 16px", fontSize: 13, color: S.text, cursor: "pointer" }}>
                  <Building2 size={16} color={accent} />
                  <div style={{ flex: 1 }}>{v.name}</div>
                  <span style={{ fontSize: 10, color: S.textMuted }}>{v.role}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {user && (
          <div onClick={handleSignOut} style={{ padding: "14px 16px", borderTop: `1px solid ${S.border}`, display: "flex", alignItems: "center", gap: 10, color: C.danger, fontSize: 14, cursor: "pointer" }}>
            <LogOut size={16} />Keluar
          </div>
        )}
      </div>
    </>
  )
}
