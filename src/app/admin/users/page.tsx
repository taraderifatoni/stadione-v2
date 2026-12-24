"use client"

import { useEffect, useState } from "react"
import { Users } from "lucide-react"
import { C } from "@/lib/design"
import { formatRoleLabel } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface VenueRoleItem {
  user_id: string
  role?: string | null
  venues?: { name?: string | null } | null
}

interface GroupedUserRole {
  id: string
  roles: VenueRoleItem[]
}

const USERS_HEADERS = {
  apikey: "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc4NTI1MjYwMCwiZXhwIjo0OTQwOTI2MjAwLCJyb2xlIjoiYW5vbiJ9.WoeLAuy5jLAlVVQfKJKIIrb870Bt3ZwKtmyBvvksLBY",
}

export default function AdminUsers() {
  const [roles, setRoles] = useState<GroupedUserRole[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("https://api.stadione.pro/rest/v1/venue_roles?select=user_id,role,venues(name)", { headers: USERS_HEADERS })
      .then((r) => r.json())
      .then((data: unknown) => {
        if (!Array.isArray(data)) {
          setError("Gagal memuat daftar pengguna.")
          return
        }
        const map: Record<string, GroupedUserRole> = {}
        ;(data as VenueRoleItem[]).forEach((r) => {
          if (!map[r.user_id]) map[r.user_id] = { id: r.user_id, roles: [] }
          map[r.user_id].roles.push(r)
        })
        setRoles(Object.values(map))
      })
      .catch(() => setError("Gagal terhubung ke server."))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div style={{ padding: 16 }}>
      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat daftar pengguna…" count={4} />
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <Users size={18} color={C.accent} />
            <span style={{ fontSize: 13, fontWeight: 600, color: C.textSec }}>
              {roles.length.toLocaleString("id-ID")} pengguna dengan peran venue
            </span>
          </div>

          {roles.length === 0 ? (
            <AdminEmptyState
              icon={Users}
              title="Belum ada pengguna dengan peran"
              description="Pengguna yang diberi akses pemilik, manajer, atau staf venue akan tampil di sini."
              actionLabel="Kelola venue"
              actionHref="/admin/venues"
            />
          ) : (
            roles.map((u) => (
              <div
                key={u.id}
                style={{
                  background: C.surface,
                  borderRadius: 14,
                  padding: 14,
                  border: `1px solid ${C.border}`,
                  marginBottom: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 8 }}>
                  ID Pengguna: {u.id?.slice(0, 8)}…
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {u.roles.map((r, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "4px 8px",
                        borderRadius: 6,
                        background: `${C.primary}22`,
                        color: C.primaryLight,
                      }}
                    >
                      {formatRoleLabel(r.role)} {r.venues?.name ? `· ${r.venues.name}` : ""}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  )
}
