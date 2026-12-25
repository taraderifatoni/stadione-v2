"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { formatDateId } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminLoadingState, AdminPageHeader, AdminStatusBadge } from "@/components/admin/AdminUI"

interface AdminMemberRow {
  id: string
  user_id?: string | null
  end_date?: string | null
  status?: string | null
  venues?: { name?: string | null; slug?: string | null } | null
  membership_plans?: { name?: string | null } | null
}

export default function AdminMembers() {
  const [members, setMembers] = useState<AdminMemberRow[]>([])
  const [loading, setLoading] = useState(true)
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("members")
      .select("id, user_id, end_date, status, venues(name, slug), membership_plans(name)")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => {
        const rows = Array.isArray(data) ? (data as unknown as AdminMemberRow[]) : []
        setMembers(rows)
        setLoading(false)
        const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[]
        if (ids.length > 0) {
          fetch(`/api/admin/people?ids=${ids.join(",")}`)
            .then((r) => (r.ok ? r.json() : { names: {} }))
            .then((body: { names: Record<string, string> }) => setNames(body.names || {}))
            .catch(() => setNames({}))
        }
      })
  }, [])

  const columns: AdminColumn<AdminMemberRow>[] = [
    { key: "name", label: "Nama", render: (m) => <span style={{ fontWeight: 600 }}>{m.user_id ? names[m.user_id] || "Memuat…" : "Tanpa nama"}</span> },
    { key: "plan", label: "Paket", render: (m) => <span style={{ fontWeight: 600 }}>{m.membership_plans?.name || "Member"}</span> },
    { key: "venue", label: "Venue", render: (m) => m.venues?.name || "-" },
    { key: "end", label: "Berlaku s/d", width: 170, render: (m) => formatDateId(m.end_date) },
    { key: "status", label: "Status", width: 150, render: (m) => <AdminStatusBadge status={m.status} /> },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Member" subtitle={`${members.length.toLocaleString("id-ID")} member dari semua venue`} />
      {loading ? (
        <AdminLoadingState label="Memuat daftar member…" count={4} />
      ) : (
        <AdminDataTable columns={columns} rows={members} emptyText="Belum ada member." maxHeight="calc(100vh - 200px)" />
      )}
    </div>
  )
}
