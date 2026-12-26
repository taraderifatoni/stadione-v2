"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CANNED_REPLIES, CS_STATUS_LABEL, REPLY_NOTE, fmtWib } from "@/lib/cs/topics"
import { VISIT_DECLINE_REASONS, isFirstVisitConversation, visitDates, visitSlots } from "@/lib/first-visit"
import "./cs.css"

interface Msg { id: string; sender_role: "customer" | "staff" | "bot"; body: string; created_at: string }
interface Conv { id: string; subject: string; topic: string; status: keyof typeof CS_STATUS_LABEL; csat: number | null; first_response_due_at: string; first_responded_at: string | null }
type Ctx = { title: string; rows: [string, string][] } | null

/** Percakapan satu pertanyaan. staff=true: tampilan tim (admin/mitra), selain itu tampilan pelanggan. */
export function CsThread({ id, staff = false, onContext }: { id: string; staff?: boolean; onContext?: (c: Ctx) => void }) {
  const [conv, setConv] = useState<Conv | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [name, setName] = useState("")
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [missing, setMissing] = useState(false)
  const [now, setNow] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const r = await fetch(`/api/cs/conversations/${id}`)
    if (!r.ok) { setMissing(true); return }
    const j = await r.json()
    setConv(j.conversation); setMsgs(j.messages); setName(j.requesterName ?? ""); setNow(Date.now()); onContext?.(j.context ?? null)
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
  const late = !conv.first_responded_at && conv.status !== "resolved" && now > 0 && new Date(conv.first_response_due_at).getTime() < now

  return (
    <div className="cs-wrap">
      <div className="cs-row">
        <div>
          <h2 className="cs-h">{conv.subject}</h2>
          <p className="cs-sub">
            {staff && <>{name || "Pelanggan"} · </>}
            <span className={`cs-badge cs-badge-${conv.status}`}>{CS_STATUS_LABEL[conv.status]}</span>
            {late && staff && <> <span className="cs-badge cs-badge-late">Lewat target balasan</span></>}
            {!staff && !conv.first_responded_at && conv.status === "open" && <> {REPLY_NOTE}</>}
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
            <span className="cs-msg-time">{m.sender_role === "customer" ? (staff ? name || "Pelanggan" : "Anda") : "Tim Stadione"} · {fmtWib(m.created_at)}</span>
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

      {staff && conv.status !== "resolved" && isFirstVisitConversation(conv) && (
        <VisitResponse busy={busy} onSend={(b) => call(`/api/cs/conversations/${id}/visit`, "POST", b)} />
      )}

      {conv.status !== "resolved" && (
        <form className={`cs-composer${staff ? "" : " cs-composer-cust"}`} onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await call(`/api/cs/conversations/${id}/messages`, "POST", { body: text }))) setText("") }}>
          {staff && (
            <select className="cs-field" aria-label="Balasan siap pakai" value="" onChange={(e) => { const t = CANNED_REPLIES[Number(e.target.value)]?.text; if (t) setText(t) }}>
              <option value="">Balasan siap pakai (boleh diubah)…</option>
              {CANNED_REPLIES.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
            </select>
          )}
          <label className="cs-label" htmlFor="cs-reply">{staff ? `Balasan untuk ${name || "pelanggan"}` : "Tulis pesan"}</label>
          <textarea id="cs-reply" className="cs-field" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="cs-err" role="alert">{error}</p>}
          <p style={{ margin: "8px 0 0" }}><button className="cs-btn" disabled={busy || !text.trim()}>Kirim</button></p>
        </form>
      )}
      {conv.status === "resolved" && error && <p className="cs-err" role="alert">{error}</p>}
    </div>
  )
}

/** Tanggapan cepat untuk permintaan kunjungan pertama: konfirmasi, usul waktu lain, atau tolak. */
function VisitResponse({ busy, onSend }: { busy: boolean; onSend: (b: Record<string, string>) => Promise<boolean> }) {
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [reason, setReason] = useState("")
  const dates = visitDates()
  const slots = visitSlots("06:00", "21:00") // server memeriksa ulang terhadap jam buka tempat
  return (
    <div className="cs-card">
      <p className="cs-h">Tanggapi permintaan kunjungan</p>
      <p style={{ margin: "8px 0" }}><button className="cs-btn" disabled={busy} onClick={() => onSend({ outcome: "confirm" })}>Konfirmasi waktu yang diminta</button></p>
      <div className="cs-chips">
        <select className="cs-field" aria-label="Tanggal usulan" value={date} onChange={(e) => setDate(e.target.value)}><option value="">Tanggal usulan</option>{dates.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select>
        <select className="cs-field" aria-label="Jam usulan" value={time} onChange={(e) => setTime(e.target.value)}><option value="">Jam usulan</option>{slots.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <button className="cs-btn cs-btn-ghost" disabled={busy || !date || !time} onClick={() => onSend({ outcome: "suggest", date, time })}>Usulkan waktu lain</button>
      </div>
      <div className="cs-chips" style={{ marginTop: 8 }}>
        <select className="cs-field" aria-label="Alasan menolak" value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Alasan menolak</option>{VISIT_DECLINE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
        <button className="cs-btn cs-btn-ghost" disabled={busy || !reason} onClick={() => onSend({ outcome: "decline", reason })}>Tolak</button>
      </div>
    </div>
  )
}
