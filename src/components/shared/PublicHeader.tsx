"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { S, ACCENTS } from "@/lib/design"
import type { User as SupaUser } from "@supabase/supabase-js"

const NAV = [
  { href: "/venues", label: "Venue" },
  { href: "/merch", label: "Merch" },
  { href: "/fitness", label: "Fitness" },
  { href: "/academy", label: "Akademi" },
]

function isActive(pathname: string, href: string): boolean {
  if (href === "/venues") return pathname === "/venues" || pathname.startsWith("/venue/")
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Desktop-only global navigation for the public site. Mobile keeps TopBar + BottomNav. */
export function PublicHeader({
  accent = ACCENTS.public.accent,
  brandBg = ACCENTS.public.strong,
  brandInk = ACCENTS.public.ink,
  ctaInk = "#FFFFFF",
}: {
  accent?: string
  brandBg?: string
  brandInk?: string
  ctaInk?: string
} = {}) {
  const pathname = usePathname() || ""
  const [user, setUser] = useState<SupaUser | null>(null)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!cancelled) setUser(data.user)
      })
      .catch(() => {
        if (!cancelled) setUser(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const bookingActive = isActive(pathname, "/booking")
  const activeStyle = { color: S.text, borderRadius: 0, boxShadow: `inset 0 -2px 0 ${accent}` }

  return (
    <header
      className="pub-header hidden md:block"
      style={{ background: S.bgSoft, borderBottom: `1px solid ${S.border}` }}
    >
      <div className="pub-header-inner">
        <Link href="/" className="pub-header-brand" aria-label="Stadione — Beranda">
          <span
            className="pub-header-mark"
            aria-hidden="true"
            style={{ background: brandBg, color: brandInk }}
          >
            S
          </span>
          <span className="pub-header-word" style={{ color: S.text }}>
            STADIONE
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="pub-header-nav">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`pub-header-link${active ? " is-active" : ""}`}
                style={active ? activeStyle : undefined}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="pub-header-actions">
          <Link
            href="/booking"
            className={`pub-header-link${bookingActive ? " is-active" : ""}`}
            style={bookingActive ? activeStyle : undefined}
            aria-current={bookingActive ? "page" : undefined}
          >
            Booking
          </Link>
          <Link
            href="/profile"
            className="pub-header-cta"
            style={{ background: accent, color: ctaInk }}
          >
            {user ? "Profil" : "Masuk"}
          </Link>
        </div>
      </div>
    </header>
  )
}
