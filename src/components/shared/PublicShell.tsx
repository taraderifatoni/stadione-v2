"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { C, ACCENTS } from "@/lib/design"
import { BottomNav } from "./BottomNav"
import { PublicHeader } from "./PublicHeader"
import { GuideLauncher } from "@/components/cs/GuideLauncher"
import VerifyPrompt from "./VerifyPrompt"

/** Responsive shell for the public Stadione site: top header on desktop, bottom tabs on mobile. */
export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/"
  const isHome =
    pathname === "/" ||
    pathname === "/booking" ||
    pathname === "/news" ||
    pathname.startsWith("/news/") ||
    pathname.startsWith("/mitra") ||
    pathname === "/my-bookings" ||
    pathname.startsWith("/my-bookings/") ||
    pathname === "/notifications" ||
    pathname.startsWith("/notifications/")
  const isWide = pathname === "/venues" || pathname === "/news"

  return (
    <div className="flex min-h-screen w-full" style={{ background: isHome ? "#F8F7F4" : C.bg }}>
      <div className="flex min-w-0 flex-1 flex-col">
        <PublicHeader mobile />
        <VerifyPrompt />
        <main
          id="isi"
          tabIndex={-1}
          className={`mx-auto w-full flex-1 pb-20 md:pb-10 ${isHome ? "" : isWide ? "max-w-6xl" : "max-w-3xl"}`}
        >
          {children}
        </main>
        <footer className="pub-footer">
          <div className="pub-footer-inner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/stadione-horizontal-white.svg" alt="Stadione" width={154} height={39} style={{ height: 32, width: "auto" }} />
            <nav aria-label="Tautan footer">
              <a href="/venues">Venue</a>
              <a href="/merch">Merch</a>
              <a href="/fitness">Fitness</a>
              <a href="/academy">Akademi</a>
              <Link href="/news">Berita</Link>
              <a href="/profile">Profil</a>
              <a href="/juara">Untuk klub</a>
            </nav>
            <small>&copy; {new Date().getFullYear()} Stadione. Saatnya ikut main.</small>
          </div>
        </footer>
        <GuideLauncher />
        <div className="fixed inset-x-0 bottom-0 z-50 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <BottomNav accent={ACCENTS.public.accent} />
        </div>
      </div>
    </div>
  )
}
