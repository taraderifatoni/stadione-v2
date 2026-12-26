"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { loginUrl } from "@/lib/auth-redirect"
import { createClient } from "@/lib/supabase/client"
import { S, ACCENTS } from "@/lib/design"
import { NotificationBell } from "./NotificationBell"
import { ProfileMenu } from "./ProfileMenu"
import { Search } from "lucide-react"
import type { User as SupaUser } from "@supabase/supabase-js"

const NAV = [
  { href: "/venues", label: "Venue" },
  { href: "/merch", label: "Merch" },
  { href: "/fitness", label: "Fitness" },
  { href: "/academy", label: "Akademi" },
  { href: "/news", label: "Berita" },
]

function isActive(pathname: string, href: string): boolean {
  if (href === "/venues") return pathname === "/venues" || pathname.startsWith("/venue/")
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Desktop-only global navigation for the public site. Mobile keeps TopBar + BottomNav. */
export function PublicHeader({
  accent = ACCENTS.public.accent,
  merch = false,
  ctaBg,
  ctaInk = "#101010",
  mobile = false,
}: {
  accent?: string
  /** Pakai logo Stadione Merch (kode 11) alih-alih Stadione (kode 07). */
  merch?: boolean
  brandBg?: string
  brandInk?: string
  ctaBg?: string
  ctaInk?: string
  /** Tampil juga di HP (logo + pil nama). Tanpa ini header hanya tampil di desktop. */
  mobile?: boolean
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
  const activeStyle = { color: S.text, borderRadius: 0, boxShadow: `inset 0 -4px 0 ${accent}` }

  return (
    <header
      className={mobile ? "pub-header pub-header--all" : "pub-header hidden md:block"}
      style={{ background: S.bgSoft, borderBottom: `1px solid ${S.border}` }}
    >
      <div className="pub-header-inner">
        <Link href="/" className="pub-header-brand" aria-label="Stadione — Beranda">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="pub-header-logo"
            src={merch ? "/brand/merch-horizontal-white.svg" : "/brand/stadione-horizontal-white.svg"}
            alt={merch ? "Stadione Merch" : "Stadione"}
            width={154}
            height={39}
          />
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
            className={`pub-header-link pub-header-desk${bookingActive ? " is-active" : ""}`}
            style={bookingActive ? activeStyle : undefined}
            aria-current={bookingActive ? "page" : undefined}
          >
            Booking
          </Link>
          <Link href="/venues" aria-label="Cari venue" className="pub-header-icon pub-header-desk">
            <Search size={20} aria-hidden="true" />
          </Link>
          {user && <span className="pub-header-desk"><NotificationBell user={user} accent={accent} anchor="absolute" /></span>}
          {user ? (
            <ProfileMenu user={user} accent={accent} anchor="absolute" />
          ) : (
            <Link href={loginUrl(pathname)} className="pub-header-cta" style={{ background: ctaBg ?? "#F8F7F4", color: ctaInk }}>
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
