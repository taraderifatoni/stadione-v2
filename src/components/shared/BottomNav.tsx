"use client"

import { usePathname, useRouter } from "next/navigation"
import { C } from "@/lib/design"
import { MOBILE_TABS, isNavActive } from "./nav"

export function BottomNav({ accent = C.primaryLight }: { domains?: string[]; accent?: string }) {
  const pathname = usePathname()
  const router = useRouter()

  // Keputusan Owner (24 Des): Beranda, Booking, Merch, Berita, Profil.
  // Akademi dan Fitness ada di "Lainnya" pada beranda dan di menu pil nama.
  const tabs = MOBILE_TABS

  return (
    <nav
      aria-label="Navigasi bawah"
      className="app-bottom-nav"
      style={{ display: "flex", background: C.surface, borderTop: `1px solid ${C.border}`, padding: "0 0 2px", position: "relative", zIndex: 50 }}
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
            className="app-tab"
            style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, background: "none", border: "none", cursor: "pointer", padding: "8px 4px 6px", minHeight: 56, minWidth: 0, position: "relative", boxShadow: isActive ? `inset 0 3px 0 ${accent}` : "none" }}
          >
            <Icon size={22} color={isActive ? accent : C.textMuted} strokeWidth={isActive ? 2.5 : 1.5} />
            <span style={{ fontSize: 11, fontWeight: isActive ? 700 : 500, color: isActive ? accent : C.textMuted, whiteSpace: "nowrap" }}>{it.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
