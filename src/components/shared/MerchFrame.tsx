"use client"

import { usePathname } from "next/navigation"
import { ACCENTS } from "@/lib/design"
import { PublicHeader } from "@/components/shared/PublicHeader"
import Link from "next/link"
import { BottomNav } from "@/components/shared/BottomNav"
import { GuideLauncher } from "@/components/cs/GuideLauncher"

/** Konsol admin Merch memakai kerangka admin Stadione, jadi header dan menu toko tidak tampil di sana. */
export function MerchFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname?.startsWith("/merch/admin")) {
    return <>{children}</>
  }
  return (
    <div className="merch-root flex min-h-screen flex-col" data-merch-shell="v1" style={{ background: "#F8F7F4" }}>
      <PublicHeader
        merch
        mobile
        accent={ACCENTS.merch.accent}
        ctaBg={ACCENTS.merch.accent}
        ctaInk={ACCENTS.merch.ink}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <main id="isi" tabIndex={-1} className="flex-1 pb-20 md:pb-0">{children}</main>
        <footer className="m-footer">
          <div className="m-footer-inner">
            <span>© {new Date().getFullYear()} Stadione Merch. Saatnya ikut main.</span>
            <nav aria-label="Tautan Merch" className="m-footer-links">
              <Link href="/merch/templates">Koleksi desain</Link>
              <Link href="/merch/store">Toko Resmi</Link>
              <Link href="/merch/my">Tim &amp; Pesanan</Link>
              <Link href="/merch/mitra">Untuk pembuat jersey</Link>
            </nav>
          </div>
        </footer>
        <GuideLauncher />
        <div className="merch-bottom-nav fixed inset-x-0 bottom-0 z-50 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <BottomNav accent={ACCENTS.merch.accent} />
        </div>
      </div>
    </div>
  )
}
