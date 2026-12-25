"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { C } from "@/lib/design"
import { buildWorkspaceHref } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminErrorBanner, AdminLoadingState, AdminPageHeader } from "@/components/admin/AdminUI"

interface AcademyRow {
  id: string
  name?: string | null
  venues?: { name?: string | null; slug?: string | null } | null
  students?: Array<{ id: string }> | null
}

export default function AdminAcademy() {
  const [academies, setAcademies] = useState<AcademyRow[]>([])
  const [loading, setLoading] = useState(true)

  const [loadError, setLoadError] = useState("")
  useEffect(() => {
    fetch("/api/admin/academies")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status))
        return (await r.json()) as { academies: unknown[] }
      })
      .then((body) => {
        setAcademies(Array.isArray(body.academies) ? (body.academies as AcademyRow[]) : [])
        setLoading(false)
      })
      .catch(() => {
        setLoadError("Gagal memuat akademi. Muat ulang halaman.")
        setLoading(false)
      })
  }, [])

  const totalStudents = academies.reduce((s, a) => s + (a.students?.length || 0), 0)

  const columns: AdminColumn<AcademyRow>[] = [
    { key: "name", label: "Akademi", render: (a) => <span style={{ fontWeight: 600 }}>{a.name || `Akademi ${a.venues?.name || ""}`}</span> },
    { key: "venue", label: "Venue", render: (a) => a.venues?.name || "-" },
    { key: "students", label: "Murid", align: "right", width: 120, render: (a) => (a.students?.length || 0).toLocaleString("id-ID") },
    {
      key: "open",
      label: "",
      align: "right",
      width: 120,
      render: (a) =>
        a.venues?.slug ? (
          <Link href={buildWorkspaceHref(a.venues.slug, "academy")} style={{ color: C.primaryLight, fontWeight: 700, textDecoration: "none", fontSize: 13 }}>
            Buka
          </Link>
        ) : null,
    },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Akademi" subtitle={loadError ? "Data akademi belum bisa dimuat" : `${academies.length} akademi · ${totalStudents.toLocaleString("id-ID")} murid`} />
      {loadError && <AdminErrorBanner message={loadError} />}
      {loading ? (
        <AdminLoadingState label="Memuat daftar akademi…" count={3} />
      ) : (
        <AdminDataTable columns={columns} rows={academies} emptyText="Belum ada akademi." />
      )}
    </div>
  )
}
