"use client"

import { usePathname } from "next/navigation"
import { C, ACCENTS } from "@/lib/design"
import { BottomNav } from "./BottomNav"
import { PublicHeader } from "./PublicHeader"

/** Responsive shell for the public Stadione site: top header on desktop, bottom tabs on mobile. */
export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/"
  const isWide = pathname === "/" || pathname === "/venues"

  return (
    <div className="flex min-h-screen w-full" style={{ background: C.bg }}>
      <div className="flex min-w-0 flex-1 flex-col">
        <PublicHeader />
        <main
          className={`mx-auto w-full flex-1 pb-20 md:pb-10 ${isWide ? "max-w-6xl" : "max-w-3xl"}`}
        >
          {children}
        </main>
        <div className="fixed inset-x-0 bottom-0 z-50 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <BottomNav accent={ACCENTS.public.accent} />
        </div>
      </div>
    </div>
  )
}
