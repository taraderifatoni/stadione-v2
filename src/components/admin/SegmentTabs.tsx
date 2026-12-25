"use client"

import Link from "next/link"
import { C } from "@/lib/design"

export interface SegmentTab {
  key: string
  label: string
  href?: string
}

/** Tab kecil di bawah judul halaman. Pakai href untuk pindah halaman, atau onSelect untuk tab dalam halaman. */
export function SegmentTabs({ tabs, active, onSelect }: { tabs: SegmentTab[]; active: string; onSelect?: (key: string) => void }) {
  const base = {
    minHeight: 36,
    padding: "0 14px",
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    textDecoration: "none",
    border: `1px solid ${C.border}`,
  } as const
  return (
    <div role="tablist" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
      {tabs.map((t) => {
        const on = t.key === active
        const style = { ...base, background: on ? C.primary : "transparent", color: on ? "#FFFFFF" : C.textSec, cursor: "pointer" }
        if (t.href && !on) return <Link key={t.key} href={t.href} role="tab" aria-selected={false} style={style}>{t.label}</Link>
        return (
          <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onSelect?.(t.key)} style={style}>
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
