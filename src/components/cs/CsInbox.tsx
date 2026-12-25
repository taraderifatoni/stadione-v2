"use client"

import { Fragment, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { C } from "@/lib/design"
import { CS_SCOPE_LABEL, CS_STATUS_LABEL, fmtWib } from "@/lib/cs/topics"
import { CsThread } from "./CsThread"
import "./cs.css"

interface Row { id: string; requester_name?: string; subject: string; scope: "venue" | "merch" | "umum"; status: keyof typeof CS_STATUS_LABEL; is_problem: boolean; first_response_due_at: string; first_responded_at: string | null; last_message_at: string }
type Ctx = { title: string; rows: [string, string][] } | null

/**
 * Kotak masuk CS untuk tim: admin melihat semua, mitra hanya percakapan tentang booking/pesanannya.
 * Layar lebar: daftar | percakapan | booking atau pesanan terkait. HP: satu kolom.
 */
export function CsInbox({ initialScope = "", problemOnly = false, selectedId = null, title = "Kotak masuk pelanggan", venueId, hrefFor = (id: string) => `/admin/cs/${id}`, homeHref = "/admin/cs" }: { initialScope?: string; problemOnly?: boolean; selectedId?: string | null; title?: string; venueId?: string; hrefFor?: (id: string) => string; homeHref?: string }) {
  const [scope, setScope] = useState(initialScope)
  const [problem, setProblem] = useState(problemOnly)
  const [status, setStatus] = useState("aktif")
  const [rows, setRows] = useState<Row[] | null>(null)
  const [denied, setDenied] = useState(false)
  const [now, setNow] = useState(0)
  const [sel, setSel] = useState<string | null>(selectedId)
  const [ctx, setCtx] = useState<Ctx>(null)
  const onContext = useCallback((c: Ctx) => setCtx(c), [])

  useEffect(() => {
    const q = new URLSearchParams({ view: "staff", status })
    if (scope) q.set("scope", scope)
    if (problem) q.set("problem", "1")
    if (venueId) q.set("venueId", venueId)
    void fetch(`/api/cs/conversations?${q}`).then(async (r) => {
      if (r.status === 403) { setDenied(true); return }
      setRows((await r.json()).items ?? []); setNow(Date.now())
    })
  }, [scope, problem, status, venueId])

  if (denied) return <p style={{ color: C.textSec }}>Anda belum punya akses ke kotak masuk CS.</p>
  const late = (r: Row) => !r.first_responded_at && r.status !== "resolved" && new Date(r.first_response_due_at).getTime() < now

  return (
    <div style={{ color: C.text, padding: "20px 24px" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>{title}</h1>
      <p className="cs-sub">Diurutkan dari yang paling mendesak. Setiap percakapan sudah terhubung ke booking atau pesanannya. <Link href="/admin/cs/pertanyaan" style={{ color: C.textSec, textDecoration: "underline" }}>Pertanyaan yang belum terjawab pemandu</Link></p>
      <div className="cs-chips" role="group" aria-label="Filter">
        {!initialScope && [["", "Semua"], ["venue", "Venue"], ["merch", "Merch"], ["umum", "Umum"]].map(([v, l]) => (
          <button key={v} className="cs-chip" aria-pressed={scope === v} onClick={() => setScope(v)}>{l}</button>
        ))}
        <button className="cs-chip" aria-pressed={problem} onClick={() => setProblem(!problem)}>Hanya kendala</button>
        <select className="cs-chip" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="aktif">Belum selesai</option><option value="open">Menunggu balasan kami</option>
          <option value="waiting_customer">Menunggu pelanggan</option><option value="resolved">Selesai</option>
        </select>
      </div>

      <div className="cs-inbox" data-sel={sel ? "1" : "0"}>
        <section className="cs-inbox-list" aria-label="Daftar percakapan">
          {rows === null ? <p className="cs-sub">Memuat…</p> : rows.length === 0 ? <p className="cs-sub">Tidak ada percakapan. Semua beres.</p> : rows.map((r) => (
            <button key={r.id} onClick={() => { setSel(r.id); setCtx(null); window.history.replaceState(null, "", hrefFor(r.id)) }}
              className={`cs-card cs-link${sel === r.id ? " cs-sel" : ""}`} style={{ width: "100%", textAlign: "left", font: "inherit", background: "transparent", cursor: "pointer" }}>
              <div className="cs-row">
                <span className="cs-h" style={{ fontSize: 15 }}>{r.is_problem ? "⚠ " : ""}{r.subject}</span>
                <span>
                  {late(r) && <span className="cs-badge cs-badge-late">Lewat target</span>}{" "}
                  <span className={`cs-badge cs-badge-${r.status}`}>{CS_STATUS_LABEL[r.status]}</span>
                </span>
              </div>
              <p className="cs-sub">{r.requester_name ?? "Pelanggan"} · {CS_SCOPE_LABEL[r.scope]} · {fmtWib(r.last_message_at)}</p>
            </button>
          ))}
        </section>

        <section className="cs-inbox-main" aria-label="Percakapan">
          {sel ? (
            <>
              <button className="cs-btn cs-btn-ghost cs-back" onClick={() => { setSel(null); window.history.replaceState(null, "", homeHref) }}>← Daftar</button>
              <CsThread key={sel} id={sel} staff onContext={onContext} />
            </>
          ) : <p className="cs-empty-main">Pilih percakapan di sebelah kiri.</p>}
        </section>

        <aside className="cs-inbox-side" aria-label="Pesanan terkait">
          {sel && ctx && (
            <div className="cs-card">
              <p className="cs-h">{ctx.title} terkait</p>
              <dl className="cs-dl">{ctx.rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
            </div>
          )}
          {sel && !ctx && <p className="cs-sub">Percakapan ini tidak terkait pesanan tertentu.</p>}
        </aside>
      </div>
    </div>
  )
}
