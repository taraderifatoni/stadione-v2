"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const ITEMS = [
  { href: "/merch", label: "Katalog", match: (p: string) => p === "/merch" },
  { href: "/merch/templates", label: "Motif", match: (p: string) => p.startsWith("/merch/templates") },
  { href: "/merch/studio/new", label: "Studio", match: (p: string) => p.startsWith("/merch/studio") },
  { href: "/merch/mitra", label: "Mitra", match: (p: string) => p.startsWith("/merch/mitra") || p.startsWith("/merch/partner") },
  { href: "/merch/my", label: "Tim & Pesanan", match: (p: string) => p === "/merch/my" || p.startsWith("/merch/rancangan") || p.startsWith("/merch/team") || p.startsWith("/merch/orders") },
  { href: "/merch/store", label: "Toko Resmi", match: (p: string) => p.startsWith("/merch/store") },
]

/** Satu baris tab Merch, satu-satunya navigasi lokal. Akun dan Keluar ada di menu profil header. */
export function MerchSubnav({ forcePath }: { forcePath?: string } = {}) {
  const live = usePathname() || ""
  const pathname = forcePath ?? live
  return (
    <nav aria-label="Navigasi Merch" className="m-tabs">
      <div className="m-tabs-inner">
        {ITEMS.map((item) => (
          <Link key={item.label} href={item.href} className="m-tab-link" aria-current={item.match(pathname) ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
