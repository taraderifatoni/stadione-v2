"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { TopBar } from "@/components/shared/TopBar"
import { C } from "@/lib/design"
import { ChevronLeft } from "lucide-react"

const Card = ({ children, style }: any) => <div style={{ background: C.surface, borderRadius: 14, padding: 16, border: `1px solid ${C.border}`, ...style }}>{children}</div>
const periodLabel = (p: string) => { const m = /^(\d{4})-Q([1-4])$/.exec(p); return m ? `Kuartal ${m[2]} ${m[1]}` : p }

function Report() {
  const router = useRouter()
  const studentId = useSearchParams().get("student")
  const supabase = useMemo(() => createClient(), [])
  const [children, setChildren] = useState<any[]>([])
  const [student, setStudent] = useState<any>(null)
  const [reports, setReports] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    if (!studentId) {
      supabase.from("students").select("id, name, academies(venues(name))").order("name")
        .then(({ data }: any) => { setChildren(data || []); setLoading(false) })
      return
    }
    Promise.all([
      supabase.from("students").select("id, name, age_group, academies(venues(name))").eq("id", studentId).maybeSingle(),
      supabase.from("report_cards").select("id, period, scores, total_score, coach_notes, published_at").eq("student_id", studentId).eq("status", "published").order("period", { ascending: false }),
    ]).then(([s, r]: any[]) => { setStudent(s.data); setReports(r.data || []); setLoading(false) })
  }, [studentId, supabase])

  const back = <ChevronLeft size={20} color={C.text} onClick={() => router.back()} style={{ cursor: "pointer" }} />
  if (loading) return <div><TopBar mobileOnly title="Raport" left={back} /><div style={{ textAlign: "center", padding: 60, color: C.textMuted }}>Memuat...</div></div>

  if (!studentId) return (
    <div>
      <TopBar mobileOnly title="Raport" left={back} />
      <div style={{ padding: "0 16px 16px" }}>
        {children.length === 0
          ? <div style={{ textAlign: "center", paddingTop: 60, fontSize: 13, color: C.textMuted }}>Belum ada anak terdaftar. Daftarkan anak ke program akademi dulu.</div>
          : children.map((c: any) => (
            <div key={c.id} onClick={() => router.push(`/academy/report?student=${c.id}`)} style={{ cursor: "pointer", marginBottom: 8 }}>
              <Card><div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{c.name}</div><div style={{ fontSize: 12, color: C.textMuted }}>{c.academies?.venues?.name}</div></Card>
            </div>))}
      </div>
    </div>
  )

  if (!student) return (
    <div><TopBar mobileOnly title="Raport" left={back} /><div style={{ textAlign: "center", paddingTop: 60, fontSize: 13, color: C.textMuted }}>Murid tidak ditemukan.</div></div>
  )

  const latest = reports[0]
  return (
    <div>
      <TopBar mobileOnly title="Raport" sub={student.name} left={back} />
      <div style={{ padding: "0 16px 16px" }}>
        <div style={{ textAlign: "center", padding: "16px 0" }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: C.text }}>{student.name}</div>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 2 }}>{student.academies?.venues?.name}{student.age_group ? ` · ${student.age_group}` : ""}</div>
        </div>
        {!latest ? (
          <Card style={{ textAlign: "center" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 6 }}>Raport belum terbit</div>
            <div style={{ fontSize: 13, color: C.textMuted }}>Raport akan muncul di sini setelah pelatih menerbitkannya.</div>
          </Card>
        ) : (
          <>
            <Card style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 10 }}>{periodLabel(latest.period)}</div>
              {(latest.scores || []).map((c: any) => (
                <div key={c.key} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 12, color: C.textSec }}>{c.name} ({c.weight}%)</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: C.accent }}>{c.score}/5</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 2, background: C.elevated }}><div style={{ height: "100%", borderRadius: 2, background: c.score >= 4 ? "#4CAF50" : c.score >= 3 ? C.accent : "#E65100", width: `${(c.score / 5) * 100}%` }} /></div>
                </div>
              ))}
              <hr style={{ border: "none", borderTop: `1px solid ${C.border}`, margin: "12px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ fontSize: 14, fontWeight: 600, color: C.text }}>Rata-rata</span><span style={{ fontSize: 20, fontWeight: 800, color: C.accent }}>{Number(latest.total_score).toFixed(1)}</span></div>
              {latest.coach_notes && <div style={{ marginTop: 12, fontSize: 13, color: C.textSec, whiteSpace: "pre-wrap" }}>{latest.coach_notes}</div>}
            </Card>
            {reports.length > 1 && (
              <Card>
                <div style={{ fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 8 }}>Perkembangan</div>
                {reports.map((r: any) => (
                  <div key={r.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0", color: C.textSec }}><span>{periodLabel(r.period)}</span><b style={{ color: C.text }}>{Number(r.total_score).toFixed(1)}</b></div>
                ))}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function AcademyReportPage() { return <Suspense><Report /></Suspense> }
