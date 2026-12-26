"use client"

import { useCallback, useEffect, useState } from "react"
import { api } from "./_ui"

type Msg = { id: string; sender_role: string; body: string; masked: boolean; created_at: string; raw_body?: string }

const LABEL: Record<string, string> = { buyer: "Pembeli", partner: "Mitra", admin: "Stadione" }

/** Chat pesanan. Kontak pribadi disamarkan di server; admin melihat catatan aslinya. */
export function OrderChat({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [side, setSide] = useState("")
  const [live, setLive] = useState(true)
  const [notice, setNotice] = useState("")
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [warn, setWarn] = useState("")

  const load = useCallback(async () => {
    const r = await api(`/api/merch/orders/${orderId}/chat`)
    if (r.ok) { setMsgs(r.data.messages || []); setSide(r.data.side); setLive(!!r.data.open); setNotice(r.data.notice || "") }
  }, [orderId])

  useEffect(() => {
    if (!open) return
    let stop = false
    const tick = async () => { if (!stop) await load() }
    void tick()
    const t = setInterval(tick, 15000)
    return () => { stop = true; clearInterval(t) }
  }, [open, load])

  async function send() {
    if (!text.trim() || sending) return
    setSending(true); setWarn("")
    const r = await api(`/api/merch/orders/${orderId}/chat`, { method: "POST", body: JSON.stringify({ body: text }) })
    setSending(false)
    if (!r.ok) { setWarn((r as any).error || "Pesan gagal terkirim"); return }
    setText("")
    if (r.data.notice) setWarn(r.data.notice)
    await load()
  }

  return (
    <div className="m-card m-stack">
      <div className="m-row-between">
        <strong>Chat pesanan</strong>
        <button type="button" className="m-btn m-btn-sm" onClick={() => setOpen(o => !o)}>{open ? "Tutup" : "Buka chat"}</button>
      </div>
      {open && (
        <>
          <p className="m-small m-muted">{notice || "Semua komunikasi lewat Stadione. Nomor HP, email, dan tautan otomatis disembunyikan."}</p>
          <div className="m-stack" style={{ maxHeight: 320, overflowY: "auto", gap: 8 }} aria-live="polite">
            {msgs.length === 0 && <div className="m-empty">Belum ada pesan.</div>}
            {msgs.map(m => {
              const mine = (side === "admin" ? m.sender_role === "admin" : m.sender_role === side)
              return (
                <div key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%", padding: "8px 12px", borderRadius: 14, background: mine ? "#161616" : "#efede8", color: mine ? "#fff" : "#161616" }}>
                  <div className="m-small" style={{ opacity: 0.7 }}>{LABEL[m.sender_role] || m.sender_role}</div>
                  <div>{m.body}</div>
                  {side === "admin" && m.raw_body && <div className="m-small" style={{ opacity: 0.7, marginTop: 4 }}>Asli: {m.raw_body}</div>}
                </div>
              )
            })}
          </div>
          {live ? (
            <div className="m-stack" style={{ gap: 8 }}>
              <textarea className="m-input" rows={2} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Tulis pesan" aria-label="Tulis pesan" />
              {warn && <p className="m-small" role="status">{warn}</p>}
              <button type="button" className="m-btn m-btn-primary" disabled={sending || !text.trim()} onClick={send}>Kirim</button>
            </div>
          ) : <p className="m-small m-muted">Chat sudah ditutup untuk pesanan ini.</p>}
        </>
      )}
    </div>
  )
}
