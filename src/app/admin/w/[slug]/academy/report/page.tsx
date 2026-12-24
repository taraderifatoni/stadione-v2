"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { ChevronLeft, GraduationCap } from "lucide-react"
import { C } from "@/lib/design"
import { REPORT_CATEGORIES, SCORE_LABELS, recentPeriods, totalScore, buildScores } from "@/lib/academy-report"
import { createClient } from "@/lib/supabase/client"
import { buildWorkspaceHref } from "@/components/admin/admin-helpers"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  ADMIN_SECONDARY_BTN_STYLE,
  AdminEmptyState,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface ReportApiResponse {
  report?: {
    status: string
    coach_notes?: string | null
    scores?: Array<{ key: string; score: number }> | null
  } | null
  error?: string
}

function Form() {
  const { slug } = useParams<{ slug: string }>()
  const studentId = useSearchParams().get("student") || ""
  const periods = recentPeriods(new Date().toISOString().slice(0, 10))
  const [name, setName] = useState("")
  const [period, setPeriod] = useState(periods[0].value)
  const [scores, setScores] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState("")
  const [status, setStatus] = useState<string>("")
  const [loadedKey, setLoadedKey] = useState<string>("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)

  const currentKey = `${studentId}:${period}`
  const loading = Boolean(studentId) && loadedKey !== currentKey

  useEffect(() => {
    if (!studentId) return
    let live = true
    createClient()
      .from("students")
      .select("name")
      .eq("id", studentId)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setName((data as { name?: string } | null)?.name || "")
      })
    return () => {
      live = false
    }
  }, [studentId])

  useEffect(() => {
    if (!studentId) return
    let live = true
    fetch(`/api/academy/report?studentId=${encodeURIComponent(studentId)}&period=${encodeURIComponent(period)}`)
      .then((r) => r.json())
      .then((j: ReportApiResponse) => {
        if (!live) return
        const r = j.report
        if (!r) {
          setStatus("")
          setScores({})
          setNotes("")
        } else {
          setStatus(r.status)
          setNotes(r.coach_notes || "")
          setScores(Object.fromEntries((r.scores || []).map((s) => [s.key, String(s.score)])))
        }
        setMsg("")
        setLoadedKey(`${studentId}:${period}`)
      })
      .catch(() => {
        if (live) setLoadedKey(`${studentId}:${period}`)
      })
    return () => {
      live = false
    }
  }, [studentId, period])

  if (!studentId) {
    return (
      <div style={{ padding: 16, maxWidth: 520 }}>
        <AdminEmptyState
          icon={GraduationCap}
          title="Murid belum dipilih"
          description="Pilih murid terlebih dahulu dari tab Murid di halaman Akademi untuk mengisi rapor."
          actionLabel="Kembali ke Akademi"
          actionHref={buildWorkspaceHref(slug, "academy")}
        />
      </div>
    )
  }

  const built = buildScores(scores)
  const locked = status === "published"

  async function save(publish: boolean) {
    setBusy(true)
    setMsg("")
    const res = await fetch("/api/academy/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, period, scores, notes, publish }),
    })
    const j = (await res.json().catch(() => ({}))) as ReportApiResponse
    setBusy(false)
    if (!res.ok || !j.report) {
      setMsg(j.error || "Gagal menyimpan rapor.")
      return
    }
    setStatus(j.report.status)
    setMsg(publish ? "Rapor diterbitkan ke orang tua." : "Draf rapor tersimpan.")
  }

  return (
    <div style={{ padding: 16, maxWidth: 520 }}>
      <Link
        href={buildWorkspaceHref(slug, "academy")}
        style={{
          ...ADMIN_SECONDARY_BTN_STYLE,
          marginBottom: 14,
          padding: "0 14px",
        }}
      >
        <ChevronLeft size={16} />
        <span>Kembali ke Akademi</span>
      </Link>

      <div style={{ fontSize: 18, fontWeight: 700, color: C.text, marginBottom: 4 }}>
        Rapor {name || "Murid"}
      </div>

      <div style={{ marginTop: 14 }}>
        <label htmlFor="report-period" style={ADMIN_LABEL_STYLE}>
          Periode
        </label>
        <select
          id="report-period"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          style={ADMIN_INPUT_STYLE}
        >
          {periods.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div style={{ marginTop: 16 }}>
          <AdminLoadingState label="Memuat data rapor…" count={2} />
        </div>
      ) : (
        <>
          {status && (
            <div style={{ fontSize: 12, fontWeight: 600, color: locked ? "#4CAF50" : C.accent, margin: "10px 0" }}>
              {locked ? "Sudah terbit (tidak bisa diubah)" : "Status: Draf"}
            </div>
          )}

          {REPORT_CATEGORIES.map((c) => (
            <div key={c.key} style={{ marginTop: 12 }}>
              <label htmlFor={`score-${c.key}`} style={ADMIN_LABEL_STYLE}>
                {c.name} (bobot {c.weight}%)
              </label>
              <select
                id={`score-${c.key}`}
                disabled={locked}
                value={scores[c.key] || ""}
                onChange={(e) => setScores({ ...scores, [c.key]: e.target.value })}
                style={ADMIN_INPUT_STYLE}
              >
                <option value="">Pilih nilai</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={String(n)}>
                    {n} — {SCORE_LABELS[n]}
                  </option>
                ))}
              </select>
            </div>
          ))}

          <div style={{ marginTop: 14 }}>
            <label htmlFor="report-notes" style={ADMIN_LABEL_STYLE}>
              Catatan pelatih (opsional)
            </label>
            <textarea
              id="report-notes"
              disabled={locked}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              rows={4}
              style={{ ...ADMIN_INPUT_STYLE, resize: "vertical" }}
            />
          </div>

          {built && (
            <div style={{ fontSize: 14, color: C.text, margin: "14px 0" }}>
              Rata-rata berbobot: <strong>{totalScore(built)}</strong>
            </div>
          )}

          {msg && (
            <div role="status" style={{ fontSize: 13, color: C.accent, marginBottom: 12 }}>
              {msg}
            </div>
          )}

          {!locked && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button
                type="button"
                disabled={!built || busy}
                onClick={() => save(false)}
                style={{
                  ...ADMIN_SECONDARY_BTN_STYLE,
                  flex: 1,
                  opacity: !built || busy ? 0.55 : 1,
                  cursor: built && !busy ? "pointer" : "not-allowed",
                }}
              >
                {busy ? "Menyimpan…" : "Simpan draf"}
              </button>
              <button
                type="button"
                disabled={!built || busy}
                onClick={() => {
                  if (window.confirm("Terbitkan rapor ke orang tua? Setelah terbit tidak bisa diubah.")) {
                    void save(true)
                  }
                }}
                style={{
                  ...ADMIN_PRIMARY_BTN_STYLE,
                  flex: 1,
                  background: built ? C.primary : C.border,
                  opacity: !built || busy ? 0.65 : 1,
                  cursor: built && !busy ? "pointer" : "not-allowed",
                }}
              >
                {busy ? "Menerbitkan…" : "Terbitkan"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 16 }}><AdminLoadingState label="Memuat rapor…" count={2} /></div>}>
      <Form />
    </Suspense>
  )
}
