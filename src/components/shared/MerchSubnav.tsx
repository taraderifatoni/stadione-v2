"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { S, ACCENTS } from "@/lib/design"

const ITEMS = [
  { href: "/merch", label: "Katalog", match: (p: string) => p === "/merch" },
  { href: "/merch/templates", label: "Motif", match: (p: string) => p.startsWith("/merch/templates") },
  { href: "/merch/studio/new", label: "Studio", match: (p: string) => p.startsWith("/merch/studio") },
  { href: "/merch/my", label: "Tim & Pesanan", match: (p: string) => p === "/merch/my" || p.startsWith("/merch/team") || p.startsWith("/merch/orders") },
  { href: "/merch/store", label: "Toko Resmi", match: (p: string) => p.startsWith("/merch/store") },
  { href: "/merch/my", label: "Akun", match: () => false },
]

export function MerchSubnav() {
  const pathname = usePathname() || ""
  const accent = ACCENTS.merch.accent

  return (
    <nav aria-label="Navigasi Merch" style={{ background: S.bgSoft, borderBottom: `1px solid ${S.border}` }}>
      <div
        className="mx-auto flex flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1.5 px-4 py-2 md:px-6"
        style={{ maxWidth: 1240 }}
      >
        {ITEMS.map((item, idx) => {
          const active = item.match(pathname)
          return (
            <Link
              key={`${item.label}-${idx}`}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-bold whitespace-nowrap"
              style={{
                color: active ? ACCENTS.merch.ink : S.textSec,
                background: active ? accent : "transparent",
                border: `1px solid ${active ? accent : "transparent"}`,
              }}
            >
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
