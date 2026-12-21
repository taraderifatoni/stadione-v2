"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Calendar, ChevronDown, CreditCard, Home, LogOut, Bell, ShieldCheck, Settings, User as UserIcon } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { UserAvatar } from "./UserAvatar"
import type { User as SupaUser } from "@supabase/supabase-js"

const ITEMS = [
  { href: "/", icon: Home, title: "Kembali ke Beranda", sub: "Cari lapangan dan venue" },
  { href: "/profile", icon: UserIcon, title: "Akun Saya", sub: "Profil, anak, dan data pribadi" },
  { href: "/my-bookings", icon: Calendar, title: "Booking Saya", sub: "Jadwal dan riwayat sewa" },
  { href: "/notifications", icon: Bell, title: "Notifikasi", sub: "Booking dan pembayaran" },
  { href: "/profile/payments", icon: CreditCard, title: "Pembayaran", sub: "Riwayat dan metode bayar" },
  { href: "/profile/privacy", icon: Settings, title: "Pengaturan & Keamanan", sub: "Privasi dan data akun" },
]

function displayName(user: SupaUser): string {
  const meta = (user.user_metadata || {}) as Record<string, unknown>
  return String(meta.full_name || meta.name || user.email?.split("@")[0] || "Akun Saya")
}

/** Menu profil: pil nama + avatar yang membuka dropdown akun (gaya referensi Kreatifio). */
export function ProfileMenu({ user, accent = "#FF304F", compact = false, anchor = "fixed" }: { user: SupaUser; accent?: string; compact?: boolean; anchor?: "fixed" | "absolute" }) {
  const [open, setOpen] = useState(false)
  const [isStaff, setIsStaff] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const name = displayName(user)

  useEffect(() => {
    let cancelled = false
    createClient().from("venue_roles").select("role").eq("user_id", user.id).limit(1)
      .then(({ data }) => { if (!cancelled) setIsStaff(!!data && data.length > 0) })
    return () => { cancelled = true }
  }, [user.id])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    document.addEventListener("mousedown", onDown); document.addEventListener("touchstart", onDown); document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey) }
  }, [open])

  async function logout() {
    await createClient().auth.signOut()
    setOpen(false)
    router.push("/login")
    router.refresh()
  }

  const rowStyle = { display: "flex", alignItems: "center", gap: 14, padding: "12px 20px", textDecoration: "none", color: "#F8F7F4", minHeight: 52 } as const

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu akun ${name}`}
        onClick={() => setOpen((v) => !v)}
        style={{ display: "inline-flex", alignItems: "center", gap: 10, background: compact ? "none" : "#26262A", border: compact ? "none" : "1px solid #3A3A3E", borderRadius: 999, padding: compact ? 0 : "4px 12px 4px 4px", cursor: "pointer", color: "#F8F7F4", fontWeight: 700, fontSize: 14, minHeight: 40 }}
      >
        <UserAvatar user={user} size={compact ? 32 : 32} accent={accent} />
        {!compact && <span style={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>}
        {!compact && <ChevronDown size={16} aria-hidden="true" />}
      </button>

      {open && (
        <div role="menu" style={{ ...(anchor === "fixed" ? { position: "fixed", top: 58, right: 12 } : { position: "absolute", top: "calc(100% + 12px)", right: 0 }), width: "min(92vw, 360px)", maxHeight: "calc(100vh - 100px)", overflowY: "auto", background: "#1B1B1E", border: "1px solid #3A3A3E", borderRadius: 18, boxShadow: "0 16px 48px rgba(0,0,0,.55)", zIndex: 80 }}>
          <div style={{ padding: "18px 20px", borderBottom: "1px solid #3A3A3E" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontSize: 17, color: "#F8F7F4", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</strong>
              {user.email_confirmed_at && <span style={{ fontSize: 12, fontWeight: 700, color: "#0E5A37", background: "#CFF3DF", padding: "3px 10px", borderRadius: 999, flexShrink: 0 }}>Terverifikasi</span>}
            </div>
            <div style={{ fontSize: 13, color: "#C9C8CE", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.email}</div>
          </div>
          {ITEMS.map((it) => {
            const Icon = it.icon
            return (
              <Link key={it.href} href={it.href} role="menuitem" onClick={() => setOpen(false)} style={rowStyle}>
                <Icon size={20} color="#C9C8CE" aria-hidden="true" />
                <span style={{ display: "grid" }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{it.title}</span>
                  <span style={{ fontSize: 12.5, color: "#9A99A1" }}>{it.sub}</span>
                </span>
              </Link>
            )
          })}
          {isStaff && (
            <a href="https://admin.stadione.pro" role="menuitem" style={{ ...rowStyle, background: "#101010", borderTop: "1px solid #3A3A3E", borderBottom: "1px solid #3A3A3E" }}>
              <ShieldCheck size={20} color={accent} aria-hidden="true" />
              <span style={{ display: "grid" }}>
                <span style={{ fontWeight: 800, fontSize: 15 }}>Panel Admin</span>
                <span style={{ fontSize: 12.5, color: "#9A99A1" }}>Kelola venue dan booking</span>
              </span>
            </a>
          )}
          <button type="button" role="menuitem" onClick={logout} style={{ ...rowStyle, width: "100%", background: "none", border: "none", cursor: "pointer", color: "#FF6B80", fontWeight: 700, fontSize: 15, textAlign: "left" }}>
            <LogOut size={20} aria-hidden="true" /> Keluar
          </button>
        </div>
      )}
    </div>
  )
}
