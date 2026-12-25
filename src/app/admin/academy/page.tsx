"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { buildWorkspaceHref } from "@/components/admin/admin-helpers"
import { AdminColumn, AdminDataTable, AdminLoadingState, AdminPageHeader } from "@/components/admin/AdminUI"

interface AcademyRow {
  id: string
  name?: string | null
  venues?: { name?: string | null; slug?: string | null } | null
  students?: Array<{ id: string }> | null
}

export default function AdminAcademy() {
  const [academies, setAcademies] = useState<AcademyRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("academies")
      .select("id, name, venues(name, slug), students:students(id)")
      .limit(200)
      .then(({ data }) => {
        setAcademies(Array.isArray(data) ? (data as unknown as AcademyRow[]) : [])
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
      <AdminPageHeader title="Akademi" subtitle={`${academies.length} akademi · ${totalStudents.toLocaleString("id-ID")} murid`} />
      {loading ? (
        <AdminLoadingState label="Memuat daftar akademi…" count={3} />
      ) : (
        <AdminDataTable columns={columns} rows={academies} emptyText="Belum ada akademi." />
      )}
    </div>
  )
}
