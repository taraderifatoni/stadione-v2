"use client"
import { Suspense, useEffect, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { C } from "@/lib/design"
import { REPORT_CATEGORIES, SCORE_LABELS, recentPeriods, totalScore, buildScores } from "@/lib/academy-report"
import { createClient } from "@/lib/supabase/client"
import { ChevronLeft } from "lucide-react"

const sel = { width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 } as const

function Form() {
  const { slug } = useParams<{ slug: string }>()
  const router = useRouter()
  const studentId = useSearchParams().get("student") || ""
  const periods = recentPeriods(new Date().toISOString().slice(0, 10))
  const [name, setName] = useState("")
  const [period, setPeriod] = useState(periods[0].value)
  const [scores, setScores] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState("")
  const [status, setStatus] = useState<string>("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    createClient().from("students").select("name").eq("id", studentId).maybeSingle().then(({ data }: any) => setName(data?.name || ""))
  }, [studentId])

  useEffect(() => {
    setMsg(""); setStatus(""); setScores({}); setNotes("")
    fetch(`/api/academy/report?studentId=${studentId}&period=${period}`).then(r => r.json()).then(j => {
      const r = j.report
      if (!r) return
      setStatus(r.status); setNotes(r.coach_notes || "")
      setScores(Object.fromEntries((r.scores || []).map((s: any) => [s.key, String(s.score)])))
    }).catch(() => {})
  }, [studentId, period])

  const built = buildScores(scores)
  const locked = status === "published"

  async function save(publish: boolean) {
    setBusy(true); setMsg("")
    const res = await fetch("/api/academy/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId, period, scores, notes, publish }) })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMsg(j.error || "Gagal menyimpan"); return }
    setStatus(j.report.status); setMsg(publish ? "Raport diterbitkan ke orang tua" : "Draf tersimpan")
  }

  return (
    <div style={{ padding: 16, maxWidth: 520 }}>
      <button onClick={() => router.push(`/admin/w/${slug}/academy`)} style={{ background: "none", border: "none", color: C.textSec, display: "flex", alignItems: "center", gap: 4, cursor: "pointer", marginBottom: 8 }}><ChevronLeft size={16} />Kembali</button>
      <div style={{ fontSize: 18, fontWeight: 700, color: C.text }}>Raport {name}</div>
      <label style={{ fontSize: 12, color: C.textMuted, display: "block", margin: "12px 0 4px" }}>Periode</label>
      <select value={period} onChange={e => setPeriod(e.target.value)} style={sel}>{periods.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
      {status && <div style={{ fontSize: 12, color: locked ? "#4CAF50" : C.accent, margin: "8px 0" }}>{locked ? "Sudah terbit (tidak bisa diubah)" : "Draf"}</div>}
      {REPORT_CATEGORIES.map(c => (
        <div key={c.key} style={{ marginTop: 12 }}>
          <label style={{ fontSize: 12, color: C.textMuted, display: "block", marginBottom: 4 }}>{c.name} (bobot {c.weight}%)</label>
          <select disabled={locked} value={scores[c.key] || ""} onChange={e => setScores({ ...scores, [c.key]: e.target.value })} style={sel}>
            <option value="">Pilih nilai</option>
            {[5, 4, 3, 2, 1].map(n => <option key={n} value={String(n)}>{n} - {SCORE_LABELS[n]}</option>)}
          </select>
        </div>
      ))}
      <label style={{ fontSize: 12, color: C.textMuted, display: "block", margin: "12px 0 4px" }}>Catatan pelatih (opsional)</label>
      <textarea disabled={locked} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} rows={4} style={{ ...sel, resize: "vertical" }} />
      {built && <div style={{ fontSize: 13, color: C.text, margin: "12px 0" }}>Rata-rata berbobot: <b>{totalScore(built)}</b></div>}
      {msg && <div style={{ fontSize: 13, color: C.accent, marginBottom: 8 }}>{msg}</div>}
      {!locked && (
        <div style={{ display: "flex", gap: 8 }}>
          <button disabled={!built || busy} onClick={() => save(false)} style={{ flex: 1, padding: "12px 0", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, cursor: built ? "pointer" : "not-allowed" }}>Simpan draf</button>
          <button disabled={!built || busy} onClick={() => { if (confirm("Terbitkan raport? Setelah terbit tidak bisa diubah.")) save(true) }} style={{ flex: 1, padding: "12px 0", borderRadius: 10, border: "none", background: built ? C.primary : C.border, color: "#fff", fontWeight: 700, cursor: built ? "pointer" : "not-allowed" }}>Terbitkan</button>
        </div>
      )}
    </div>
  )
}

export default function Page() { return <Suspense><Form /></Suspense> }
