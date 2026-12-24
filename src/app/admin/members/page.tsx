"use client"

import { useEffect, useState } from "react"
import { Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatDateId } from "@/components/admin/admin-helpers"
import {
  AdminEmptyState,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

interface AdminMemberRow {
  id: string
  end_date?: string | null
  status?: string | null
  venues?: { name?: string | null; slug?: string | null } | null
  membership_plans?: { name?: string | null } | null
}

export default function AdminMembers() {
  const [members, setMembers] = useState<AdminMemberRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("members")
      .select("*, venues(name, slug), membership_plans(name)")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data }) => {
        setMembers(Array.isArray(data) ? (data as AdminMemberRow[]) : [])
        setLoading(false)
      })
  }, [])

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat daftar member…" count={4} />
      ) : (
        <>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.textSec, marginBottom: 12 }}>
            {members.length.toLocaleString("id-ID")} member dari semua venue
          </div>

          {members.length === 0 ? (
            <AdminEmptyState
              icon={Users}
              title="Belum ada member"
              description="Anggota membership dari seluruh venue akan muncul di sini setelah ada yang mendaftar."
              actionLabel="Lihat daftar venue"
              actionHref="/admin/venues"
            />
          ) : (
            members.map((m) => (
              <div
                key={m.id}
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
                    {m.membership_plans?.name || "Member"}
                  </div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                    {m.venues?.name || "Venue"} · Berlaku s/d {formatDateId(m.end_date)}
                  </div>
                </div>
                <div style={{ flexShrink: 0 }}>
                  <AdminStatusBadge status={m.status} />
                </div>
              </div>
            ))
          )}
        </>
      )}
    </div>
  )
}
