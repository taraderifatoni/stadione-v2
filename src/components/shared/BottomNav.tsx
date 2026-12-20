"use client"

import { usePathname, useRouter } from "next/navigation"
import { C } from "@/lib/design"
import { MOBILE_TABS, isNavActive } from "./nav"

export function BottomNav({ accent = C.primaryLight }: { domains?: string[]; accent?: string }) {
  const pathname = usePathname()
  const router = useRouter()

  // Owner decision: Beranda, Booking, Merch, Akademi, Profil.
  // Fitness remains reachable from the drawer/sidebar and the landing card.
  const tabs = MOBILE_TABS

  return (
    <nav
      aria-label="Navigasi bawah"
      style={{ display: "flex", background: C.surface, borderTop: `1px solid ${C.border}`, padding: "6px 0 10px", position: "relative", zIndex: 50 }}
    >
      {tabs.map((it) => {
        const isActive = isNavActive(pathname, it.href)
        const Icon = it.icon
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => router.push(it.href)}
            aria-current={isActive ? "page" : undefined}
            style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, background: "none", border: "none", cursor: "pointer", padding: 4, minWidth: 0 }}
          >
            <Icon size={20} color={isActive ? accent : C.textMuted} strokeWidth={isActive ? 2.5 : 1.5} />
            <span style={{ fontSize: 10, fontWeight: isActive ? 600 : 400, color: isActive ? accent : C.textMuted, whiteSpace: "nowrap" }}>{it.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
