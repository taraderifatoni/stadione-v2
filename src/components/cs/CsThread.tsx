"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CS_STATUS_LABEL, replyPromise, topicById } from "@/lib/cs/topics"
import "./cs.css"

interface Msg { id: string; sender_role: "customer" | "staff" | "bot"; body: string; created_at: string }
interface Conv { id: string; subject: string; topic: string; status: keyof typeof CS_STATUS_LABEL; csat: number | null; first_response_due_at: string; first_responded_at: string | null }

const fmt = (iso: string) => new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

/** Percakapan satu pertanyaan. staff=true: tampilan tim (admin/mitra), selain itu tampilan pelanggan. */
export function CsThread({ id, staff = false, onContext }: { id: string; staff?: boolean; onContext?: (c: { title: string; rows: [string, string][] } | null) => void }) {
  const [conv, setConv] = useState<Conv | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [missing, setMissing] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const r = await fetch(`/api/cs/conversations/${id}`)
    if (!r.ok) { setMissing(true); return }
    const j = await r.json()
    setConv(j.conversation); setMsgs(j.messages); onContext?.(j.context ?? null)
  }, [id, onContext])

  useEffect(() => { const t0 = setTimeout(load, 0); const t = setInterval(load, 20000); return () => { clearTimeout(t0); clearInterval(t) } }, [load])
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }) }, [msgs.length])

  async function call(url: string, method: string, body: unknown) {
    setBusy(true); setError("")
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    setBusy(false)
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error || "Gagal, coba lagi"); return false }
    await load(); return true
  }

  if (missing) return <p className="cs-sub">Percakapan tidak ditemukan.</p>
  if (!conv) return <p className="cs-sub">Memuat…</p>
  const mine = staff ? "staff" : "customer"
  const late = !conv.first_responded_at && conv.status !== "resolved" && new Date(conv.first_response_due_at) < new Date()

  return (
    <div>
      <div className="cs-row">
        <div>
          <h2 className="cs-h">{conv.subject}</h2>
          <p className="cs-sub">
            <span className={`cs-badge cs-badge-${conv.status}`}>{CS_STATUS_LABEL[conv.status]}</span>
            {late && staff && <> <span className="cs-badge cs-badge-late">Lewat target balasan</span></>}
            {!staff && !conv.first_responded_at && conv.status === "open" && <> {replyPromise(topicById(conv.topic)?.replyHours ?? 24)}</>}
          </p>
        </div>
        {conv.status !== "resolved"
          ? <button className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => call(`/api/cs/conversations/${id}`, "PATCH", { action: "resolve" })}>{staff ? "Tandai selesai" : "Masalah sudah beres"}</button>
          : <button className="cs-btn cs-btn-ghost" disabled={busy} onClick={() => call(`/api/cs/conversations/${id}`, "PATCH", { action: "reopen" })}>Buka lagi</button>}
      </div>

      <div className="cs-thread" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={`cs-msg ${m.sender_role === mine ? "cs-msg-mine" : "cs-msg-other"}`}>
            {m.body}
            <span className="cs-msg-time">{m.sender_role === "customer" ? (staff ? "Pelanggan" : "Anda") : "Tim Stadione"} · {fmt(m.created_at)}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {conv.status === "resolved" && !staff && (
        <div className="cs-card">
          <p className="cs-h">{conv.csat ? "Terima kasih atas penilaian Anda" : "Seberapa terbantu Anda?"}</p>
          <div className="cs-chips">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className="cs-chip" aria-pressed={conv.csat === n} disabled={busy || !!conv.csat}
                onClick={() => call(`/api/cs/conversations/${id}`, "PATCH", { action: "csat", csat: n })}>{"★".repeat(n)}</button>
            ))}
          </div>
        </div>
      )}

      {conv.status !== "resolved" && (
        <form onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await call(`/api/cs/conversations/${id}/messages`, "POST", { body: text }))) setText("") }}>
          <label className="cs-label" htmlFor="cs-reply">{staff ? "Balasan untuk pelanggan" : "Tulis pesan"}</label>
          <textarea id="cs-reply" className="cs-field" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="cs-err" role="alert">{error}</p>}
          <p><button className="cs-btn" disabled={busy || !text.trim()}>Kirim</button></p>
        </form>
      )}
      {conv.status === "resolved" && error && <p className="cs-err" role="alert">{error}</p>}
    </div>
  )
}
