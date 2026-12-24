"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronRight, GraduationCap } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { buildWorkspaceHref } from "@/components/admin/admin-helpers"
import { AdminEmptyState, AdminLoadingState } from "@/components/admin/AdminUI"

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
      .select("*, venues(name, slug), students:students(id)")
      .limit(20)
      .then(({ data }) => {
        setAcademies(Array.isArray(data) ? (data as AcademyRow[]) : [])
        setLoading(false)
      })
  }, [])

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat daftar akademi…" count={3} />
      ) : academies.length === 0 ? (
        <AdminEmptyState
          icon={GraduationCap}
          title="Belum ada akademi"
          description="Akademi dapat dibuat dari ruang kerja masing-masing venue pada menu Akademi."
          actionLabel="Buka daftar venue"
          actionHref="/admin/venues"
        />
      ) : (
        academies.map((a) => {
          const cardContent = (
            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: 14,
                border: `1px solid ${C.border}`,
                marginBottom: 10,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                minHeight: 60,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <GraduationCap size={17} color={C.primaryLight} style={{ flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: C.text,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {a.name || `Akademi ${a.venues?.name || ""}`}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: C.textMuted }}>
                  {a.venues?.name || "Venue"} · {(a.students?.length || 0).toLocaleString("id-ID")} murid
                </div>
              </div>
              {a.venues?.slug && <ChevronRight size={18} color={C.textMuted} style={{ flexShrink: 0 }} />}
            </div>
          )

          if (a.venues?.slug) {
            return (
              <Link
                key={a.id}
                href={buildWorkspaceHref(a.venues.slug, "academy")}
                style={{ textDecoration: "none", display: "block" }}
              >
                {cardContent}
              </Link>
            )
          }

          return <div key={a.id}>{cardContent}</div>
        })
      )}
    </div>
  )
}
