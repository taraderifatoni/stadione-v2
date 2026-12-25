"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { C } from "@/lib/design"
import { CS_SCOPE_LABEL, CS_STATUS_LABEL } from "@/lib/cs/topics"
import "./cs.css"

interface Row { id: string; subject: string; scope: "venue" | "merch" | "umum"; status: keyof typeof CS_STATUS_LABEL; is_problem: boolean; first_response_due_at: string; first_responded_at: string | null; last_message_at: string }

/** Kotak masuk CS untuk tim: admin melihat semua, mitra hanya percakapan tentang booking/pesanannya. */
export function CsInbox({ initialScope = "", problemOnly = false }: { initialScope?: string; problemOnly?: boolean }) {
  const [scope, setScope] = useState(initialScope)
  const [problem, setProblem] = useState(problemOnly)
  const [status, setStatus] = useState("aktif")
  const [rows, setRows] = useState<Row[] | null>(null)
  const [denied, setDenied] = useState(false)
  const [now, setNow] = useState(0)

  useEffect(() => {
    const q = new URLSearchParams({ view: "staff", status })
    if (scope) q.set("scope", scope)
    if (problem) q.set("problem", "1")
    void fetch(`/api/cs/conversations?${q}`).then(async (r) => {
      if (r.status === 403) { setDenied(true); return }
      setRows((await r.json()).items ?? []); setNow(Date.now())
    })
  }, [scope, problem, status])

  if (denied) return <p style={{ color: C.textSec }}>Anda belum punya akses ke kotak masuk CS.</p>
  const late = (r: Row) => !r.first_responded_at && r.status !== "resolved" && new Date(r.first_response_due_at).getTime() < now

  return (
    <div style={{ color: C.text, maxWidth: 900 }}>
      <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>Kotak masuk pelanggan</h1>
      <p className="cs-sub">Satu antrean untuk venue dan Merch. Setiap percakapan sudah terhubung ke booking atau pesanannya.</p>
      <div className="cs-chips" role="group" aria-label="Filter">
        {[["", "Semua"], ["venue", "Venue"], ["merch", "Merch"], ["umum", "Umum"]].map(([v, l]) => (
          <button key={v} className="cs-chip" aria-pressed={scope === v} onClick={() => setScope(v)}>{l}</button>
        ))}
        <button className="cs-chip" aria-pressed={problem} onClick={() => setProblem(!problem)}>Hanya kendala</button>
        <select className="cs-chip" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="aktif">Belum selesai</option><option value="open">Menunggu balasan kami</option>
          <option value="waiting_customer">Menunggu pelanggan</option><option value="resolved">Selesai</option>
        </select>
      </div>
      {rows === null ? <p className="cs-sub">Memuat…</p> : rows.length === 0 ? <p className="cs-sub">Tidak ada percakapan. Semua beres.</p> : rows.map((r) => (
        <Link key={r.id} href={`/admin/cs/${r.id}`} className="cs-card cs-link">
          <div className="cs-row">
            <span className="cs-h" style={{ fontSize: 15 }}>{r.is_problem ? "⚠ " : ""}{r.subject}</span>
            <span>
              {late(r) && <span className="cs-badge cs-badge-late">Lewat target</span>}{" "}
              <span className={`cs-badge cs-badge-${r.status}`}>{CS_STATUS_LABEL[r.status]}</span>
            </span>
          </div>
          <p className="cs-sub">{CS_SCOPE_LABEL[r.scope]} · {new Date(r.last_message_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
        </Link>
      ))}
    </div>
  )
}
