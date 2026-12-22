"use client"

import { useState } from "react"
import { User } from "lucide-react"
import type { User as SupaUser } from "@supabase/supabase-js"

function avatarUrl(user: SupaUser | null): string | null {
  const meta = (user?.user_metadata || {}) as Record<string, unknown>
  const url = meta.avatar_url || meta.picture
  return typeof url === "string" && url.startsWith("https://") ? url : null
}

function initials(user: SupaUser): string {
  const meta = (user.user_metadata || {}) as Record<string, unknown>
  const name = String(meta.full_name || meta.name || user.email || "").trim()
  const parts = name.split(/[\s@._-]+/).filter(Boolean)
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "?"
}

/** Foto profil akun yang login; cadangan inisial; belum login: ikon orang. */
export function UserAvatar({ user, size = 30, accent = "#FF304F" }: { user: SupaUser | null; size?: number; accent?: string }) {
  const [failed, setFailed] = useState(false)
  const url = avatarUrl(user)
  const base = { width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", overflow: "hidden" } as const

  if (user && url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="Foto profil" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(true)} style={{ ...base, objectFit: "cover", border: `2px solid ${accent}` }} />
    )
  }
  if (user) {
    return (
      <span aria-label="Profil" style={{ ...base, background: "#F8F7F4", color: "#101010", fontWeight: 800, fontSize: Math.round(size * 0.42), border: `2px solid ${accent}` }}>
        {initials(user)}
      </span>
    )
  }
  return (
    <span aria-hidden="true" style={{ ...base, background: `${accent}2E` }}>
      <User size={Math.round(size * 0.5)} color={accent} />
    </span>
  )
}
