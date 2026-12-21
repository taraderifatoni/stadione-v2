"use client"

import { useState, useEffect, type ReactNode } from "react"
import { useRouter, usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Bell, Menu } from "lucide-react"
import { C, S } from "@/lib/design"
import { SideDrawer } from "./SideDrawer"
import { UserAvatar } from "./UserAvatar"
import type { User as SupaUser } from "@supabase/supabase-js"

export function TopBar({ title, sub, left, right, backHref, accent = C.primaryLight, brand, hideTitleOnDesktop = false, mobileOnly = false, className }: {
  title?: string; sub?: string; left?: ReactNode; right?: ReactNode; backHref?: string; accent?: string; brand?: "stadione" | "merch"; hideTitleOnDesktop?: boolean; mobileOnly?: boolean; className?: string;
}) {
  const [user, setUser] = useState<SupaUser | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const supabase = createClient()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUser(data.user)) }, [])

  const defaultRight = (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div onClick={() => router.push("/notifications")} style={{ position: "relative", cursor: "pointer" }}>
        <Bell size={20} color={S.textSec} />
        <span style={{ position: "absolute", top: -2, right: -2, width: 8, height: 8, borderRadius: 4, background: accent }} />
      </div>
      <button type="button" aria-label="Profil" onClick={() => router.push("/profile")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex" }}>
        <UserAvatar user={user} size={32} accent={accent} />
      </button>
    </div>
  )

  const barClass = [mobileOnly ? "flex md:hidden" : "", className].filter(Boolean).join(" ") || undefined

  return (
    <>
      <div className={barClass} style={{ padding: "12px var(--tb-pad-x, 16px)", ...(mobileOnly ? {} : { display: "flex" }), alignItems: "center", justifyContent: "space-between", background: C.bg, position: "sticky", top: 0, zIndex: 40, marginInline: "var(--tb-margin-x, 0px)" }}>
        <div className={hideTitleOnDesktop ? "flex min-w-0 items-center gap-2.5 md:hidden" : "flex min-w-0 items-center gap-2.5"} style={{ minWidth: 0 }}>
          {left || (
            <button
              type="button"
              aria-label="Buka menu"
              className="flex md:hidden items-center"
              onClick={() => setDrawerOpen(true)}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
            >
              <Menu size={20} color={S.text} />
            </button>
          )}
          {brand && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="tb-brand-mark" src={brand === "merch" ? "/brand/merch-symbol-white.svg" : "/brand/stadione-symbol-white.svg"} alt="" aria-hidden="true" width={30} height={30} style={{ flexShrink: 0 }} />
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: S.text, letterSpacing: -0.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title || "Stadione"}</div>
            {sub && <div style={{ fontSize: 11, color: S.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>}
          </div>
        </div>
        <div className={hideTitleOnDesktop ? "md:ml-auto" : undefined} style={{ display: "flex", alignItems: "center", gap: 8 }}>{right || defaultRight}</div>
      </div>
      <SideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} user={user} pathname={pathname} accent={accent} />
    </>
  )
}
