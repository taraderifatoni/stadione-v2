"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { answer, chipsFor, notHelpfulHref, type GuideAction, type GuideContext, type GuideReply } from "@/lib/cs/guide/engine"
import "./cs.css"

/**
 * Pemandu Stadione. Hanya muncul di halaman yang aman (tidak ada tombol pesan/bayar di bagian bawah layar),
 * kecil di HP, dan tidak pernah di alur booking, pembayaran, atau studio.
 */
const SHOW_ON = ["/", "/venues", "/news", "/my-bookings", "/notifications", "/fitness", "/academy", "/mitra", "/merch", "/merch/my", "/merch/mitra", "/merch/koleksi"]

interface Msg { from: "bot" | "me"; text: string; actions?: GuideAction[]; reply?: GuideReply; asked?: string }

export function GuideLauncher() {
  const pathname = usePathname() || "/"
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: "Halo! Saya pemandu Stadione. Mau dibantu soal apa?" }])
  const [text, setText] = useState("")
  const [ctx, setCtx] = useState<GuideContext | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const ctxCache = useRef<{ at: number; p: Promise<GuideContext | null> } | null>(null)
  const loadCtx = useCallback(() => {
    const now = Date.now()
    if (!ctxCache.current || now - ctxCache.current.at > 60_000) {
      const p = fetch("/api/cs/guide/context", { cache: "no-store" }).then(async (r) => {
        if (!r.ok) return null
        const j = await r.json()
        const c = (j.context ?? null) as GuideContext | null
        setCtx(c); return c
      }).catch(() => null)
      ctxCache.current = { at: now, p }
    }
    return ctxCache.current.p
  }, [])

  useEffect(() => { if (open) { setTimeout(() => { void loadCtx(); inputRef.current?.focus() }, 0) } }, [open, loadCtx])
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }) }, [msgs.length, open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey)
  }, [open])

  if (!SHOW_ON.includes(pathname) && !pathname.startsWith("/news/")) return null

  const report = (t: string, kind: "no_answer" | "not_helpful", intent?: string) =>
    void fetch("/api/cs/guide/miss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t, kind, intent }) }).catch(() => {})

  async function ask(q: string) {
    const t = q.trim(); if (!t) return
    const c = await loadCtx()
    const r = answer(t, c)
    setMsgs((m) => [...m, { from: "me", text: t }, { from: "bot", text: r.text, actions: r.actions, reply: r, asked: t }])
    setText("")
    if (!r.answered) report(t, "no_answer")
  }

  return (
    <>
      {!open && (
        <button className="gd-fab" aria-label="Buka pemandu bantuan" onClick={() => setOpen(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" /></svg>
          <span className="gd-fab-label">Bantuan</span>
        </button>
      )}
      {open && (
        <div className="gd-panel" role="dialog" aria-label="Pemandu Stadione">
          <div className="cs-row gd-head">
            <div><strong>Pemandu Stadione</strong><div className="gd-sub">Aktif 24 jam</div></div>
            <button className="gd-x" aria-label="Tutup" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div className="gd-body" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={m.from === "me" ? "gd-me" : "gd-bot"}>
                <p>{m.text}</p>
                {m.actions && m.actions.length > 0 && (
                  <div className="gd-actions">{m.actions.map((a) => <Link key={a.label + a.href} href={a.href} className="gd-act" onClick={() => setOpen(false)}>{a.label}</Link>)}</div>
                )}
                {m.reply?.answered && m.reply.intent !== "sapaan" && m.reply.intent !== "terima_kasih" && m.asked && (
                  <Link className="gd-nh" href={notHelpfulHref(m.reply.intent, m.asked, ctx)} onClick={() => { report(m.asked!, "not_helpful", m.reply!.intent); setOpen(false) }}>Belum terbantu</Link>
                )}
              </div>
            ))}
            {msgs.length === 1 && <div className="gd-chips">{chipsFor(ctx).map((c) => <button key={c} className="gd-chip" onClick={() => void ask(c)}>{c}</button>)}</div>}
            <div ref={endRef} />
          </div>
          <form className="gd-form" onSubmit={(e) => { e.preventDefault(); void ask(text) }}>
            <input ref={inputRef} className="gd-input" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Ketik pertanyaan Anda" aria-label="Pertanyaan" />
            <button className="gd-send" disabled={!text.trim()}>Kirim</button>
          </form>
        </div>
      )}
    </>
  )
}
