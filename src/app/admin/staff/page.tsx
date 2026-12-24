"use client"

import { useEffect, useState } from "react"
import { UserCog } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatRoleLabel } from "@/components/admin/admin-helpers"
import { AdminEmptyState, AdminLoadingState } from "@/components/admin/AdminUI"

interface AdminStaffRow {
  user_id?: string | null
  venue_id?: string | null
  role?: string | null
  auth_users?: {
    email?: string | null
    raw_user_meta_data?: { name?: string | null } | null
  } | null
  venues?: { name?: string | null; slug?: string | null } | null
}

export default function AdminStaff() {
  const [staff, setStaff] = useState<AdminStaffRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("venue_roles")
      .select("*, auth_users:user_id(email, raw_user_meta_data), venues(name, slug)")
      .in("role", ["owner", "manager", "staff"])
      .limit(50)
      .then(({ data }) => {
        setStaff(Array.isArray(data) ? (data as AdminStaffRow[]) : [])
        setLoading(false)
      })
  }, [])

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat daftar staf…" count={4} />
      ) : staff.length === 0 ? (
        <AdminEmptyState
          icon={UserCog}
          title="Belum ada data staf"
          description="Staf dapat diundang langsung dari menu Staf di dalam ruang kerja masing-masing venue."
          actionLabel="Buka daftar venue"
          actionHref="/admin/venues"
        />
      ) : (
        staff.map((s, idx) => (
          <div
            key={`${s.user_id || "staff"}-${s.venue_id || idx}`}
            style={{
              background: C.surface,
              borderRadius: 14,
              padding: 14,
              border: `1px solid ${C.border}`,
              marginBottom: 8,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: C.text,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {s.auth_users?.raw_user_meta_data?.name ||
                  s.auth_users?.email ||
                  `Pengguna ${s.user_id?.substring(0, 8) || ""}`}
              </div>
              <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                {s.venues?.name || "Venue"}
              </div>
            </div>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "4px 10px",
                borderRadius: 6,
                background: s.role === "owner" ? C.dangerBg : s.role === "manager" ? C.successBg : C.elevated,
                color: s.role === "owner" ? "#F97066" : s.role === "manager" ? "#4CAF50" : C.accent,
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {formatRoleLabel(s.role)}
            </span>
          </div>
        ))
      )}
    </div>
  )
}
