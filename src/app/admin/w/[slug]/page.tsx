"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  BarChart3,
  Calendar,
  DollarSign,
  GraduationCap,
  Settings,
  UserCog,
  Users,
} from "lucide-react"
import { useVenue } from "./layout"
import { C } from "@/lib/design"
import { createClient } from "@/lib/supabase/client"
import { buildWorkspaceHref, formatRupiahCompact } from "@/components/admin/admin-helpers"
import { AdminLoadingState } from "@/components/admin/AdminUI"
import SetupChecklist from "@/components/partner/SetupChecklist"
import type { SetupProgress } from "@/lib/partner/checklist"

export default function WorkspaceDashboard() {
  const { slug } = useParams<{ slug: string }>()
  const ctx = useVenue()
  const [stats, setStats] = useState({ bookings: 0, members: 0, students: 0, revenue: 0 })
  const [loading, setLoading] = useState(true)
  const [setup, setSetup] = useState<SetupProgress | null>(null)

  useEffect(() => {
    if (!ctx) return
    fetch(`/api/venue/setup?venueId=${ctx.venue.id}`).then((r) => (r.ok ? r.json() : null)).then((d) => d && setSetup(d.progress)).catch(() => {})
    const supabase = createClient()
    const vid = ctx.venue.id
    const today = new Date().toISOString().split("T")[0]
    Promise.all([
      supabase.from("bookings").select("id", { count: "exact", head: true }).eq("venue_id", vid).gte("booking_date", today),
      supabase.from("members").select("id", { count: "exact", head: true }).eq("venue_id", vid).eq("status", "active"),
      supabase.from("shifts").select("id").eq("venue_id", vid).order("created_at", { ascending: false }).limit(1),
    ]).then(async ([b, m, shifts]) => {
      const shiftId = shifts.data?.[0]?.id
      let revenue = 0
      if (shiftId) {
        const { data: pt } = await supabase
          .from("pos_transactions")
          .select("amount")
          .eq("shift_id", shiftId)
          .eq("status", "completed")
        const rows = Array.isArray(pt) ? (pt as Array<{ amount?: number | string | null }>) : []
        revenue = rows.reduce((sum, t) => sum + Number(t.amount || 0), 0)
      }
      const { data: acad } = await supabase.from("academies").select("id").eq("venue_id", vid).single()
      let studentCount = 0
      if (acad) {
        const { count } = await supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("academy_id", acad.id)
        studentCount = count || 0
      }
      setStats({ bookings: b.count || 0, members: m.count || 0, students: studentCount, revenue })
      setLoading(false)
    })
  }, [ctx])

  const items = [
    { icon: Calendar, label: "Booking aktif", value: stats.bookings.toLocaleString("id-ID"), color: C.primaryLight },
    { icon: DollarSign, label: "Pendapatan shift", value: formatRupiahCompact(stats.revenue), color: "#4CAF50" },
    { icon: Users, label: "Member aktif", value: stats.members.toLocaleString("id-ID"), color: C.accent },
    { icon: GraduationCap, label: "Murid akademi", value: stats.students.toLocaleString("id-ID"), color: "#FFB300" },
  ]

  const actions = [
    { icon: Calendar, label: "Booking", href: buildWorkspaceHref(slug, "bookings") },
    { icon: Settings, label: "Lapangan & harga", href: buildWorkspaceHref(slug, "courts") },
    { icon: Users, label: "Member", href: buildWorkspaceHref(slug, "members") },
    { icon: UserCog, label: "Staf", href: buildWorkspaceHref(slug, "staff") },
    { icon: GraduationCap, label: "Akademi", href: buildWorkspaceHref(slug, "academy") },
    { icon: BarChart3, label: "Laporan", href: buildWorkspaceHref(slug, "reports") },
    { icon: Settings, label: "Pengaturan", href: buildWorkspaceHref(slug, "settings") },
  ]

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat ringkasan venue…" count={3} />
      ) : (
        <>
          {setup && <SetupChecklist progress={setup} />}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 20 }}>
            {items.map((s, i) => (
              <div
                key={i}
                style={{
                  background: C.surface,
                  borderRadius: 14,
                  padding: 14,
                  border: `1px solid ${C.border}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: `${s.color}18`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <s.icon size={14} color={s.color} />
                  </div>
                  <span style={{ fontSize: 12, color: C.textMuted }}>{s.label}</span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Aksi Cepat</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {actions.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                style={{
                  textDecoration: "none",
                  background: C.surface,
                  borderRadius: 14,
                  padding: "14px 12px",
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  minHeight: 72,
                  textAlign: "center",
                }}
              >
                <a.icon size={20} color={C.primaryLight} />
                <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{a.label}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
