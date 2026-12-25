"use client"

import { useEffect, useState } from "react"
import { C } from "@/lib/design"
import { formatRoleLabel } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader } from "@/components/admin/AdminUI"

interface VenueRoleItem {
  user_id: string
  role?: string | null
  display_name?: string | null
  venues?: { name?: string | null } | null
}

interface GroupedUserRole {
  id: string
  name: string
  roles: VenueRoleItem[]
}

// Halaman ini juga memuat Staf: daftar peran venue dibaca dari sumber yang sama.
export default function AdminUsers() {
  const [users, setUsers] = useState<GroupedUserRole[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")

  useEffect(() => {
    fetch("/api/admin/platform-data?kind=roles")
      .then((r) => r.json())
      .then((data: unknown) => {
        if (!Array.isArray(data)) {
          setError("Gagal memuat daftar pengguna.")
          return
        }
        const map: Record<string, GroupedUserRole> = {}
        ;(data as VenueRoleItem[]).forEach((r) => {
          if (!map[r.user_id]) map[r.user_id] = { id: r.user_id, name: r.display_name || `Pengguna ${r.user_id.slice(0, 8)}`, roles: [] }
          map[r.user_id].roles.push(r)
        })
        setUsers(Object.values(map))
      })
      .catch(() => setError("Gagal terhubung ke server."))
      .finally(() => setLoading(false))
  }, [])

  const filtered = users.filter((u) => {
    const needle = query.trim().toLowerCase()
    if (!needle) return true
    return u.name.toLowerCase().includes(needle) || u.roles.some((r) => (r.venues?.name || "").toLowerCase().includes(needle))
  })

  const columns: AdminColumn<GroupedUserRole>[] = [
    { key: "name", label: "Pengguna", width: 260, render: (u) => <span style={{ fontWeight: 600 }}>{u.name}</span> },
    {
      key: "roles",
      label: "Peran di venue",
      render: (u) => (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {u.roles.map((r, i) => (
            <span key={i} style={{ fontSize: 12, fontWeight: 600, padding: "3px 8px", borderRadius: 6, background: `${C.primary}22`, color: C.primaryLight, whiteSpace: "nowrap" }}>
              {formatRoleLabel(r.role)}
              {r.venues?.name ? ` · ${r.venues.name}` : ""}
            </span>
          ))}
        </div>
      ),
    },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Pengguna" subtitle={`${users.length.toLocaleString("id-ID")} pengguna dengan peran venue, termasuk staf`} />
      {error && <AdminErrorBanner message={error} />}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari nama pengguna atau venue…"
        aria-label="Cari pengguna"
        style={{ width: "100%", maxWidth: 420, minHeight: 40, padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14, marginBottom: 12 }}
      />
      {loading ? <AdminLoadingState label="Memuat daftar pengguna…" count={4} /> : <AdminDataTable columns={columns} rows={filtered} emptyText="Belum ada pengguna dengan peran venue." />}
    </div>
  )
}
